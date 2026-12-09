const fs = require('fs');
const path = require('path');

function cargarEnvE2E() {
  const archivo = path.join(__dirname, '..', '.env.e2e');
  if (!fs.existsSync(archivo)) return;
  for (const linea of fs.readFileSync(archivo, 'utf8').split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith('#')) continue;
    const igual = limpia.indexOf('=');
    if (igual === -1) continue;
    const clave = limpia.slice(0, igual).trim();
    const valor = limpia.slice(igual + 1).trim();
    if (process.env[clave] === undefined) process.env[clave] = valor;
  }
}

function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable ${nombre}. Copiá e2e/.env.e2e.example a e2e/.env.e2e y completala.`);
  }
  return valor;
}

module.exports = { cargarEnvE2E, requerida };
