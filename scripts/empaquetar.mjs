// Arma el ZIP para instalar TAMO CREATOR en Windows sin Git ni terminal:
//
//   TAMO-CREATOR-<versión>/
//     Instalar TAMO CREATOR.cmd    doble clic para instalar (instalador/instalar.ps1)
//     LEEME.txt                    qué hace el instalador y qué avisos de Windows pueden salir
//     app/                         el repositorio tal como está en Git
//
// Uso:  npm run empaquetar                  (del último commit)
//       npm run empaquetar -- --indice      (de lo que está en el índice de Git, para probar antes del commit)
//
// Solo lleva archivos que están en Git: nada de .env, proyectos/, skills/local/ ni video-demo/.
// El ZIP queda en dist-instalador/, que no se sube al repositorio.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = path.join(RAIZ, 'dist-instalador');
const git = (args, opciones = {}) => execFileSync('git', args, { cwd: RAIZ, maxBuffer: 1 << 26, ...opciones });
const texto = (args) => git(args, { encoding: 'utf8' }).trim();

const indice = process.argv.includes('--indice');
const arbol = indice ? texto(['write-tree']) : 'HEAD';
const origen = indice ? 'el índice de Git' : `el commit ${texto(['rev-parse', '--short', 'HEAD'])}`;
if (!indice && texto(['status', '--porcelain', '--untracked-files=no'])) {
  console.warn('Ojo: tienes cambios sin commit. El ZIP lleva el último commit, sin esos cambios.\n');
}

const existe = (ruta) => { try { git(['cat-file', '-e', `${arbol}:${ruta}`], { stdio: 'ignore' }); return true; } catch { return false; } };
const necesarios = ['package.json', 'package-lock.json', 'instalador/instalar.ps1', 'instalador/comun.ps1', 'instalador/requisitos.ps1',
  'instalador/desinstalar.ps1', 'instalador/Instalar TAMO CREATOR.cmd', 'instalador/LEEME.txt'];
const faltan = necesarios.filter((r) => !existe(r));
if (faltan.length) { console.error(`Faltan en ${origen}: ${faltan.join(', ')}`); process.exit(1); }

const { version } = JSON.parse(texto(['show', `${arbol}:package.json`]));
const carpeta = `TAMO-CREATOR-${version}`;
const zip = path.join(SALIDA, `${carpeta}-Windows.zip`);

// Lo que va suelto en la raíz del paquete, tal como está en Git y con los finales de línea de Windows (.gitattributes).
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tamo-paquete-'));
try {
  const sueltos = ['instalador/Instalar TAMO CREATOR.cmd', 'instalador/LEEME.txt'].map((ruta) => {
    const archivo = path.join(tmp, path.basename(ruta));
    fs.writeFileSync(archivo, git(['cat-file', '--filters', `${arbol}:${ruta}`]));
    return archivo;
  });
  fs.mkdirSync(SALIDA, { recursive: true });
  fs.rmSync(zip, { force: true });
  git(['archive', '--format=zip', '-9', `--prefix=${carpeta}/`, ...sueltos.map((f) => `--add-file=${f}`), `--prefix=${carpeta}/app/`, '-o', zip, arbol]);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

const datos = fs.readFileSync(zip);
console.log(`Listo: ${path.relative(RAIZ, zip)}`);
console.log(`  ${(datos.length / 1048576).toFixed(1)} MB · versión ${version} · desde ${origen}`);
console.log(`  SHA-256 ${createHash('sha256').update(datos).digest('hex')}`);
