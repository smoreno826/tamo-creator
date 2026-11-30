// Instala las skills incluidas en skills/vendor/ para los dos agentes:
//
//   Claude Code →  ~/.claude/skills   (o CLAUDE_CONFIG_DIR/skills)
//   Codex       →  ~/.agents/skills
//
// Nunca reemplaza una skill que ya tengas. Sin internet, sin cuentas y sin costo.
//
// Uso:  npm run instalar-skills

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'vendor');
const DESTINOS = [
  { agente: 'Claude Code', dir: path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'skills') },
  { agente: 'Codex', dir: path.join(os.homedir(), '.agents', 'skills') },
];

const skills = fs.existsSync(ORIGEN) ? fs.readdirSync(ORIGEN).filter((n) => fs.existsSync(path.join(ORIGEN, n, 'SKILL.md'))) : [];
if (!skills.length) { console.error('No encontré skills en skills/vendor/. Descarga otra vez el repositorio completo.'); process.exit(1); }

// lstat y no exists: así también se respeta un enlace, aunque apunte a algo que ya no existe.
const yaEsta = (ruta) => { try { fs.lstatSync(ruta); return true; } catch { return false; } };

let fallas = 0;
for (const { agente, dir } of DESTINOS) {
  let nuevas = 0, existentes = 0;
  try {
    fs.mkdirSync(dir, { recursive: true });
    for (const s of skills) {
      const final = path.join(dir, s);
      if (yaEsta(final)) { existentes++; continue; }
      // Se copia con otro nombre y se cambia al final: si algo falla, no queda una skill a medias.
      const temporal = path.join(dir, `.${s}.instalando`);
      fs.rmSync(temporal, { recursive: true, force: true });
      fs.cpSync(path.join(ORIGEN, s), temporal, { recursive: true });
      fs.renameSync(temporal, final);
      nuevas++;
    }
    console.log(`  ${agente}: ${nuevas} instaladas, ${existentes} que ya tenías y no se tocaron  (${dir})`);
  } catch (e) { fallas++; console.error(`  ${agente}: no se pudieron instalar en ${dir}. ${e.message}`); }
}
process.exit(fallas ? 1 : 0);
