// Qué puede hacer Claude cuando trabaja en un proyecto.
//
// Se escribe en proyectos/<id>/.tamo/permisos.json y se usa igual desde la app y desde la terminal
// (claude --settings .tamo/permisos.json). Todo lo que no esté aquí queda bloqueado o te lo pregunta.
//
// Comprobado con Claude Code 2.1.314 (ver docs/BITACORA.md):
//  · tus carpetas de sonidos y grabaciones se abren en SOLO LECTURA (no puede borrar, mover ni editar con sus herramientas);
//  · no alcanza tu sesión de Higgsfield, así que no puede gastar créditos;
//  · límite conocido: FFmpeg (y Node en modo libre) corre con los permisos de tu usuario.
//
// Dos niveles de acceso (lo elige el usuario en cada proyecto):
//  · protegido: --permission-mode acceptEdits. Solo lo de la lista; lo demás se bloquea.
//  · completo:  --permission-mode bypassPermissions. No pide permiso para nada, pero las reglas `deny` de aquí
//    se siguen aplicando (documentado por Claude Code). Son reglas sobre sus herramientas, no una barrera:
//    un comando hecho a propósito podría saltárselas, y la app lo dice antes de producir.

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { WIN } from './procesos.mjs';
import { TIPOS } from '../src/data/opciones.js';

// Comandos de Hyperframes que trabajan en esta computadora. Faltan a propósito los que publican, usan la nube,
// cobran, abren sesión, mandan comentarios o se quedan esperando (publish, cloud, lambda, cloudrun, billing,
// auth, templates, feedback, telemetry, upgrade, skills, preview, present, open…).
const HYPERFRAMES = [
  'init', 'lint', 'check', 'snapshot', 'render', 'info', 'compositions', 'timeline', 'history', 'docs', 'keyframes', 'compare', 'audio',
  'catalog', 'add', 'beats', 'normalize-audio', 'media-treatment', 'grade-compare', 'remove-background', 'transcribe', 'measure', 'diff',
  'doctor', 'browser ensure', 'browser path', 'usage',
];
const HYPERFRAMES_NO = ['publish', 'cloud', 'lambda', 'cloudrun', 'billing', 'auth', 'templates', 'feedback', 'telemetry', 'upgrade'];

const enAmbas = (comando) => [`Bash(${comando} *)`, `PowerShell(${comando} *)`];
export const necesita = (p, que) => Boolean(TIPOS.find((t) => t.id === p?.tipo)?.necesita.includes(que));
export const esLibre = (p) => p?.plataforma === 'claude' && p?.motor === 'libre';
/** Nivel de acceso del proyecto. Cualquier valor raro cuenta como protegido. */
export const accesoDe = (p) => (p?.acceso === 'completo' ? 'completo' : 'protegido');

/** Ruta absoluta → patrón de permisos de Claude Code, con los caracteres especiales escapados. */
export function aPatron(ruta) {
  const r = WIN ? `/${ruta[0].toLowerCase()}${ruta.slice(2).replace(/\\/g, '/')}` : ruta;
  return `/${r}`.replace(/([[\]!#*?])/g, '\\$1');
}
export const dentroDe = (padre, hijo) => { const rel = path.relative(padre, hijo); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); };

/** Revisa una carpeta que escribió el usuario. null = no escribió nada. */
export function revisarCarpeta(valor, raizApp) {
  const ruta = String(valor || '').trim().replace(/^"(.*)"$/, '$1'); // Windows copia las rutas entre comillas
  if (!ruta) return null;
  if (!path.isAbsolute(ruta) || (WIN && !/^[a-z]:[\\/]/i.test(ruta))) return { ruta, error: 'Escribe la ruta completa, por ejemplo D:\\Sonidos. Las carpetas de red necesitan una letra de unidad.' };
  let real;
  try { real = fs.realpathSync.native(ruta); if (!fs.statSync(real).isDirectory()) throw new Error('no es carpeta'); }
  catch { return { ruta, error: 'No encontré esa carpeta en esta computadora.' }; }
  const casa = os.homedir();
  const sistema = WIN ? [process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData] : ['/etc', '/bin', '/sbin', '/usr', '/System', '/Library', '/var/root'];
  if (path.parse(real).root === real || dentroDe(real, casa) || dentroDe(real, raizApp)) return { ruta, error: 'Es demasiado amplia: incluye carpetas que no son de este video. Elige una más específica.' };
  if (sistema.some((s) => s && dentroDe(s, real)) || (dentroDe(casa, real) && /^\./.test(path.relative(casa, real)))) return { ruta, error: 'Es una carpeta del sistema o de configuración. Elige una con tus archivos.' };
  return { ruta: path.resolve(ruta), real };
}

/** Carpetas del usuario que necesita este proyecto, ya revisadas. */
export function carpetasDe(p, raizApp) {
  const lista = [];
  const agrega = (nombre, valor, obligatoria) => {
    const r = revisarCarpeta(valor, raizApp);
    if (r) lista.push({ nombre, ...r });
    else if (obligatoria) lista.push({ nombre, ruta: '', error: 'Falta indicar esta carpeta.' });
  };
  if (p.audio === 'carpeta') agrega('sonidos', p.carpetaAudio, false);
  if (necesita(p, 'material')) agrega('grabaciones', p.carpetaMaterial, true);
  return lista;
}

/** Solo las skills que sirven para hacer el video (algunas skills de otras cosas traen sus propios permisos). */
function skillsDelEncargo(raizApp) {
  let incluidas = [];
  try { incluidas = fs.readdirSync(path.join(raizApp, 'skills', 'vendor')); } catch { /* sin carpeta vendor */ }
  const hyperframes = ['hyperframes', 'hyperframes-cli', 'hyperframes-registry', 'media-use'];
  return [...hyperframes, ...hyperframes.map((s) => `hyperframes:${s}`), ...incluidas.filter((n) => /^threejs-[a-z-]+$/.test(n))];
}

export function construirPermisos(dir, p, raizApp) {
  const version = JSON.parse(fs.readFileSync(path.join(raizApp, 'package.json'), 'utf8')).dependencies?.hyperframes || '';
  const libre = esLibre(p);
  const carpetas = carpetasDe(p, raizApp);
  const lectura = carpetas.filter((c) => !c.error);
  const formas = ['npx hyperframes', 'npx --yes hyperframes', ...(/^\d/.test(version) ? [`npx hyperframes@${version}`, `npx --yes hyperframes@${version}`] : [])];
  const comandos = [...HYPERFRAMES, ...(p.audio === 'generado' ? ['tts'] : [])];

  const allow = [
    ...['ffmpeg', 'ffprobe'].flatMap(enAmbas),
    ...formas.flatMap((f) => comandos.flatMap((c) => enAmbas(`${f} ${c}`))),
    ...(libre ? ['node', 'npm install', 'npm init', 'npm run', 'npx'].flatMap(enAmbas) : []),
    ...lectura.flatMap((c) => [...new Set([c.ruta, c.real])].map((r) => `Read(${aPatron(r)}/**)`)),
    ...skillsDelEncargo(raizApp).map((s) => `Skill(${s})`),
  ];
  const deny = [
    ...['higgsfield', 'higgs'].flatMap(enAmbas), 'Bash(*higgsfield*)', 'PowerShell(*higgsfield*)',
    ...['', '--yes ', '-y '].flatMap((si) => ['hyperframes', 'hyperframes@*'].flatMap((h) => HYPERFRAMES_NO.flatMap((c) => enAmbas(`npx ${si}${h} ${c}`)))),
    `Edit(${aPatron(dir)}/proyecto.json)`, `Edit(${aPatron(dir)}/.tamo/**)`,
    // Tus carpetas, en solo lectura también con acceso completo (y sin que la terminal pueda pedirte permiso para editarlas).
    ...lectura.flatMap((c) => [...new Set([c.ruta, c.real])].map((r) => `Edit(${aPatron(r)}/**)`)),
  ];

  const completo = accesoDe(p) === 'completo';
  const carpetasTxt = lectura.map((c) => `${c.ruta} (${c.nombre})`).join(' y ');
  const puede = completo
    ? ['Crear, editar y borrar archivos en cualquier carpeta a la que llegue tu usuario, sin pedirte permiso.', 'Usar cualquier programa, instalar lo que le falte y buscar en internet.']
    : ['Crear y editar archivos en la carpeta de este proyecto.'];
  if (lectura.length) puede.push(`Leer ${carpetasTxt}. Sus herramientas de edición no pueden cambiarlas.`);
  if (!completo) puede.push(libre ? 'Escribir y ejecutar su propio código con Node, instalar paquetes de npm y usar FFmpeg y Hyperframes.' : 'Usar Hyperframes y FFmpeg para crear y exportar el video.');
  const noPuede = [
    completo ? 'Gastar créditos: trabaja sin tu sesión de Higgsfield y sus comandos están bloqueados.' : 'Gastar créditos: trabaja sin tu sesión de Higgsfield.',
    'Publicar o subir el video con Hyperframes, ni usar su nube.',
    'Usar tus conectores de Claude.',
    ...(completo ? ['Cambiar la configuración de este proyecto.'] : [`${libre ? 'Usar otros programas' : 'Usar otros programas, instalar cosas'} o buscar en internet. Si lo intenta, se bloquea y te lo dice al final.`]),
  ];
  const ojo = completo
    ? 'Con acceso completo, Claude no te pide permiso para nada. Los bloqueos de arriba aplican a sus herramientas, pero un comando hecho a propósito podría saltárselos: no se puede garantizar al 100 %. Podría modificar o borrar archivos fuera del proyecto (también en tus carpetas) o instalar programas. Úsalo solo si tienes respaldo de tus archivos.'
    : libre
      ? 'En este modo, Claude ejecuta código que él mismo escribe con los permisos de tu usuario: podría tocar otros archivos de tu computadora o saltarse los límites de arriba. Si prefieres límites más estrictos, elige Hyperframes.'
      : 'FFmpeg corre con los permisos de tu usuario, así que técnicamente podría guardar archivos en otra carpeta. El encargo le pide no hacerlo.';

  return {
    archivo: {
      // La guía para desarrollar la app no aplica a los videos: confunde al agente y gasta uso.
      claudeMdExcludes: [path.join(raizApp, 'CLAUDE.md').replace(/\\/g, '/')],
      env: {
        HIGGSFIELD_CREDENTIALS_PATH: path.join(dir, '.tamo', 'sin-sesion-de-higgsfield'), // no existe: queda sin sesión
        HYPERFRAMES_NO_TELEMETRY: '1', HYPERFRAMES_NO_UPDATE_CHECK: '1', HYPERFRAMES_SKIP_SKILLS: '1',
        CLAUDE_CODE_ENABLE_TODO_TOOLS: '1', // su lista de pasos: en la app es la barra de avance; en la terminal también se ve
      },
      permissions: { allow, deny },
    },
    carpetas, resumen: { puede, noPuede, ojo },
  };
}

export async function escribirPermisos(dir, p, raizApp) {
  const r = construirPermisos(dir, p, raizApp);
  await fsp.mkdir(path.join(dir, '.tamo'), { recursive: true });
  await fsp.writeFile(path.join(dir, '.tamo', 'permisos.json'), JSON.stringify(r.archivo, null, 2));
  return r;
}
