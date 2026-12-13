/**
 * @jest-environment node
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// Se corre una copia del script en una carpeta sin archivos .env, para que el
// resultado no dependa del .env local de quien corre los tests.
const SCRIPT = path.join(__dirname, '..', '..', 'scripts', 'verificarEntorno.js');

describe('scripts/verificarEntorno.js (prebuild, #57)', () => {
  let carpeta;

  beforeEach(() => {
    carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'verificar-entorno-'));
    fs.mkdirSync(path.join(carpeta, 'scripts'));
    fs.copyFileSync(SCRIPT, path.join(carpeta, 'scripts', 'verificarEntorno.js'));
  });

  afterEach(() => {
    fs.rmSync(carpeta, { recursive: true, force: true });
  });

  const correr = (extra = {}) => {
    const env = { ...process.env, ...extra };
    if (!('REACT_APP_BACKEND_URL' in extra)) delete env.REACT_APP_BACKEND_URL;
    return spawnSync(process.execPath, [path.join(carpeta, 'scripts', 'verificarEntorno.js')], { env, encoding: 'utf8' });
  };

  it('falla el build si falta REACT_APP_BACKEND_URL', () => {
    const resultado = correr();

    expect(resultado.status).toBe(1);
    expect(resultado.stderr).toMatch(/REACT_APP_BACKEND_URL no está definida/);
  });

  it('pasa si la variable está en el entorno', () => {
    const resultado = correr({ REACT_APP_BACKEND_URL: 'https://api.example.com' });

    expect(resultado.status).toBe(0);
  });

  it('pasa si la variable está en un .env', () => {
    fs.writeFileSync(path.join(carpeta, '.env'), 'REACT_APP_BACKEND_URL="https://api.example.com"\n');

    expect(correr().status).toBe(0);
  });
});
