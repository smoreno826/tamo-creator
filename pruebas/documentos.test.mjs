// Encargos, comandos, versiones y permisos. No abre ningún programa.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TIPOS, ESFUERZOS } from '../src/data/opciones.js';
import { comando, promptMd, correccionesMd, briefMd } from '../src/lib/brief.js';
import { claveDe, revisionDe, cuantasCorrecciones, baseDe } from '../src/lib/revisiones.js';
import { construirPermisos, revisarCarpeta, aPatron } from '../server/permisos.mjs';
import { PROYECTO, RAIZ } from './ayuda.mjs';

const marca = (texto) => ({ id: texto, t: 1.5, dur: 2, forma: 'circulo', caja: { x: 0.1, y: 0.1, w: 0.2, h: 0.2 }, texto });
const grupos = [{ id: 'color', controles: [{ id: 'contraste', tipo: 'rango', min: -50, max: 50, base: 0, instruccion: 'Cambia el contraste {valor} %.' }] }];

test('los comandos no dañan acentos, sirven en cualquier terminal y respetan el esfuerzo', () => {
  for (const tipo of TIPOS) for (const plataforma of ['claude', 'codex']) for (const { id: esfuerzo } of ESFUERZOS) {
    const c = comando({ ...PROYECTO, tipo: tipo.id, plataforma, esfuerzo }, 'CORRECCIONES-v01.md');
    assert.match(c, /^[\x20-\x7e]+$/, 'solo letras sin acento');
    assert.doesNotMatch(c, /[|<>&$;`'%!]|Get-Content/, 'sin tuberías ni símbolos de una sola terminal');
    assert.ok(c.endsWith('"Lee CORRECCIONES-v01.md y sigue sus instrucciones al pie de la letra."'));
    if (plataforma === 'claude') assert.ok(c.includes(`--effort ${esfuerzo} `) && c.includes('--settings .tamo/permisos.json') && !/ -p /.test(c));
    else assert.ok(c.startsWith('codex --sandbox workspace-write ') && c.includes(`model_reasoning_effort=${esfuerzo} `) && !c.includes('exec'));
    assert.equal(c.includes('HIGGSFIELD_CREDENTIALS_PATH'), plataforma === 'codex' && tipo.necesita.includes('higgsfield'));
  }
});

test('cada versión tiene sus propias correcciones y ajustes', () => {
  const p = { ...PROYECTO, revisiones: {} };
  const v1 = revisionDe(p, claveDe('v01.mp4'));
  v1.correcciones.push(marca('Arregla la CANCIÓN'));
  v1.ajustes['color.contraste'] = 15;
  const v2 = revisionDe(p, claveDe('v02.mp4'));
  assert.deepEqual(v2, { correcciones: [], ajustes: {} });
  v2.correcciones.push(marca('Otra cosa'));
  const copia = JSON.parse(JSON.stringify(p)); // como cuando se guarda y se vuelve a abrir
  const d1 = correccionesMd(copia, { nombre: 'v01.mp4', revision: revisionDe(copia, 'v01.mp4'), grupos });
  const d2 = correccionesMd(copia, { nombre: 'v02.mp4', revision: revisionDe(copia, 'v02.mp4'), grupos });
  assert.ok(d1.includes('CANCIÓN') && d1.includes('contraste +15 %') && d1.includes('`exports/v01.mp4`') && !d1.includes('Otra cosa'));
  assert.ok(d2.includes('Otra cosa') && !d2.includes('CANCIÓN') && !d2.includes('Cambia el contraste'));
  assert.ok(!promptMd(copia).includes('Cambia el contraste'), 'los ajustes no se cuelan al producir desde cero');
  assert.equal(cuantasCorrecciones(copia, 'v01.mp4'), 1);
  assert.equal(cuantasCorrecciones(copia, 'v09.mp4'), 0);
  assert.notEqual(claveDe('v01.mp4', true), claveDe('v01.mp4'), 'un video de tu computadora no se mezcla con el del proyecto');
  assert.deepEqual([baseDe('v01.mp4'), baseDe('v01.webm'), baseDe('Mi Canción final.mp4', true)], ['v01', 'v01-webm', 'local-mi-cancion-final']);
});

test('los proyectos anteriores conservan sus correcciones, solo en la primera versión que se abre', () => {
  const p = { ...PROYECTO, correcciones: [marca('Vieja')], ajustes: { 'color.contraste': 5 } };
  delete p.revisiones;
  assert.equal(revisionDe(p, 'v01.mp4').correcciones[0].texto, 'Vieja');
  assert.deepEqual(revisionDe(p, 'v02.mp4'), { correcciones: [], ajustes: {} });
  assert.ok(!('correcciones' in p) && !('ajustes' in p));
});

test('los encargos dicen qué se puede hacer y qué no', () => {
  const p = { ...PROYECTO, tipo: 'ia', audio: 'carpeta', carpetaAudio: '"D:\\Mis sonidos"' };
  const t = promptMd(p);
  for (const x of ['GENERACIONES.json', '.tamo/modelos-ia/INDICE.md', 'solo lectura', '`D:\\Mis sonidos`', '--non-interactive --skip-skills', 'No abras previews', 'ignóralo']) assert.ok(t.includes(x), x);
  assert.ok(!t.includes('"D:\\Mis sonidos"') && briefMd(p).includes('`D:\\Mis sonidos`'));
  assert.ok(!promptMd(PROYECTO).includes('GENERACIONES.json'));
  assert.ok(promptMd({ ...PROYECTO, audio: 'carpeta', carpetaAudio: '' }).includes('no indicó su carpeta'));
  assert.ok(promptMd({ ...PROYECTO, formato: '9:16' }).includes('--resolution portrait') && promptMd({ ...PROYECTO, formato: '4:5' }).includes('1080×1350'));
  assert.ok(promptMd({ ...PROYECTO, motor: 'libre' }).includes('`node`') && !promptMd(PROYECTO).includes('`node`'));
});

test('permisos: tus carpetas en solo lectura, y sin Higgsfield ni publicar', () => {
  const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'tamo-permisos-')));
  const sonidos = path.join(tmp, 'Música [v2]'); fs.mkdirSync(sonidos);
  const dir = path.join(tmp, 'proyecto');
  for (const motor of ['hyperframes', 'libre']) {
    const { archivo, resumen } = construirPermisos(dir, { ...PROYECTO, motor, audio: 'carpeta', carpetaAudio: `"${sonidos}"` }, RAIZ);
    const { allow, deny, additionalDirectories } = archivo.permissions;
    assert.equal(additionalDirectories, undefined, 'agregar la carpeta como de trabajo permitiría borrar ahí');
    assert.ok(allow.includes(`Read(${aPatron(sonidos)}/**)`));
    assert.ok(!allow.some((r) => /^(Edit|Write)/.test(r) || /higgs|publish|cloud|\bBash\(\*|^(Bash|PowerShell|Skill)$/.test(r)));
    assert.equal(allow.includes('Bash(node *)'), motor === 'libre');
    assert.equal(allow.includes('Bash(npx *)'), motor === 'libre');
    for (const r of ['Bash(*higgsfield*)', 'PowerShell(*higgsfield*)', 'Bash(npx hyperframes publish *)', `Edit(${aPatron(dir)}/proyecto.json)`, `Edit(${aPatron(dir)}/.tamo/**)`]) assert.ok(deny.includes(r), r);
    assert.ok(!fs.existsSync(archivo.env.HIGGSFIELD_CREDENTIALS_PATH));
    assert.ok(resumen.puede.join(' ').includes(sonidos));
    assert.match(resumen.ojo, motor === 'libre' ? /saltarse los límites/ : /FFmpeg/);
  }
  fs.rmSync(tmp, { recursive: true });
});

test('se rechazan las carpetas demasiado amplias, del sistema o incompletas', () => {
  const sistema = process.platform === 'win32' ? process.env.SystemRoot : '/etc';
  for (const c of [path.parse(RAIZ).root, os.homedir(), path.dirname(os.homedir()), RAIZ, path.dirname(RAIZ), sistema, 'sonidos', path.join(RAIZ, 'no-existe')]) assert.ok(revisarCarpeta(c, RAIZ)?.error, c);
  assert.equal(revisarCarpeta('  ', RAIZ), null);
  assert.equal(revisarCarpeta(path.join(RAIZ, 'docs'), RAIZ).error, undefined);
});
