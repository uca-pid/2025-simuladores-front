const fs = require('fs');
const path = require('path');
const { requerida } = require('./env');

const BACK_URL = () => process.env.E2E_BACK_URL || 'http://localhost:4000';

async function pedir(request, metodo, ruta, { token, data } = {}) {
  const res = await request.fetch(`${BACK_URL()}${ruta}`, {
    method: metodo,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    data,
  });
  const cuerpo = await res.json().catch(() => ({}));
  if (!res.ok()) {
    throw new Error(`${metodo} ${ruta} → ${res.status()}: ${JSON.stringify(cuerpo)}`);
  }
  return cuerpo;
}

// el back limita el login a 10 por 15 min, así que se reutiliza la sesión
const ARCHIVO_SESIONES = path.join(__dirname, '..', '.auth', 'sesiones.json');

function leerSesiones() {
  try {
    return JSON.parse(fs.readFileSync(ARCHIVO_SESIONES, 'utf8'));
  } catch {
    return {};
  }
}

function tokenVigente(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return !payload.exp || payload.exp * 1000 > Date.now() + 10 * 60 * 1000;
  } catch {
    return false;
  }
}

async function login(request, quien) {
  const email = requerida(`E2E_${quien}_EMAIL`);
  const password = requerida(`E2E_${quien}_PASSWORD`);
  const sesiones = leerSesiones();
  const guardada = sesiones[email];
  if (guardada && tokenVigente(guardada.token)) return guardada;

  const { token, user } = await pedir(request, 'POST', '/users/login', { data: { email, password } });
  sesiones[email] = { token, user };
  fs.mkdirSync(path.dirname(ARCHIVO_SESIONES), { recursive: true });
  fs.writeFileSync(ARCHIVO_SESIONES, JSON.stringify(sesiones, null, 2));
  return { token, user };
}

async function contextoConSesion(browser, sesion) {
  const context = await browser.newContext();
  await context.addInitScript(({ token, user }) => {
    window.localStorage.setItem('token', token);
    window.localStorage.setItem('user', JSON.stringify(user));
  }, sesion);
  return context;
}

async function crearExamen(request, token, examen) {
  return pedir(request, 'POST', '/exams/create', { token, data: examen });
}

async function crearVentana(request, token, ventana) {
  return pedir(request, 'POST', '/exam-windows', { token, data: ventana });
}

async function inscribir(request, token, examWindowId) {
  return pedir(request, 'POST', '/inscriptions', { token, data: { examWindowId } });
}

async function cerrarVentana(request, token, examWindowId) {
  return pedir(request, 'POST', `/exam-windows/${examWindowId}/cerrar`, { token });
}

module.exports = { login, contextoConSesion, crearExamen, crearVentana, inscribir, cerrarVentana };
