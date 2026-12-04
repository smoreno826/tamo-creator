// Abre la app con un Claude, un Codex y un Higgsfield de mentira, para probar la interfaz sin gastar nada
// y sin tocar tus sesiones reales: npm run laboratorio  (http://localhost:5190)
//
// Empieza sin ninguna sesión, como recién instalado. Para "aprobar en el navegador" un inicio de sesión,
// crea el archivo aprobar-claude, aprobar-codex o aprobar-higgsfield en la carpeta del laboratorio que se muestra al abrir.
import { crearLaboratorio } from './ayuda.mjs';

const puerto = process.env.PUERTO || '5190';
const L = crearLaboratorio();
L.sesion('claude', false);
L.sesion('higgsfield', false);
// El Claude falso hace una producción de demostración: tarda medio minuto, va cumpliendo su lista de pasos
// y deja una muestra de estilo en exports/ para que se pueda revisar y corregir. DEMO=3 la hace tres veces más lenta.
L.modo({ demo: Number(process.env.DEMO) || 1 });
for (const k of Object.keys(process.env)) delete process.env[k];
Object.assign(process.env, L.env, { PUERTO: puerto });
// Aquí no hace falta fingir que se abrió desde otra sesión de Claude.
for (const k of ['CLAUDECODE', 'CLAUDE_EFFORT', 'CLAUDE_CODE_SIMPLE', 'ANTHROPIC_BASE_URL', 'ANTHROPIC_API_KEY']) delete process.env[k];
process.on('exit', () => L.borrar());
console.log(`\n  Laboratorio de TAMO CREATOR (herramientas falsas): ${L.lab}\n`);
await import('../server/index.mjs');
