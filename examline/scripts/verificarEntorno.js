/**
 * Se corre antes de `npm run build` (script "prebuild" de package.json).
 * Falla el build si REACT_APP_BACKEND_URL no está definida, para que un build
 * de producción nunca apunte a http://localhost:4000 sin que nadie se entere.
 *
 * Busca la variable igual que Create React App: primero en el entorno del
 * proceso (ej. variables de Render) y después en los archivos .env que CRA
 * lee para producción, en su orden de prioridad.
 */
const fs = require('fs');
const path = require('path');

const VARIABLE = 'REACT_APP_BACKEND_URL';
const ARCHIVOS = ['.env.production.local', '.env.local', '.env.production', '.env'];

function leerDeArchivo(archivo) {
  const ruta = path.join(__dirname, '..', archivo);
  if (!fs.existsSync(ruta)) return undefined;
  for (const linea of fs.readFileSync(ruta, 'utf8').split(/\r?\n/)) {
    const match = linea.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && match[1] === VARIABLE) {
      return match[2].replace(/^(['"])(.*)\1$/, '$2').trim();
    }
  }
  return undefined;
}

let valor = process.env[VARIABLE];
let origen = 'entorno';
for (const archivo of ARCHIVOS) {
  if (valor) break;
  valor = leerDeArchivo(archivo);
  origen = archivo;
}

if (!valor) {
  console.error(
    `\n❌ ${VARIABLE} no está definida.\n` +
    `   Definila en el entorno del build (ej. variables de Render) o en un archivo .env\n` +
    `   (ver .env.example). Sin ella, el front apuntaría a http://localhost:4000.\n`
  );
  process.exit(1);
}

console.log(`✅ ${VARIABLE}=${valor} (${origen})`);
