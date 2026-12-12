/**
 * SEB para macOS e iOS con el WebView moderno no agrega
 * X-SafeExamBrowser-ConfigKeyHash a los pedidos (#84). En ese caso SEB deja
 * el mismo hash en su API JS, calculado con la URL de la página, y lo mandamos
 * nosotros junto con esa URL para que el back lo pueda verificar.
 */

const seguridadSEB = () => window.SafeExamBrowser?.security;

const urlSinFragmento = () => {
  const url = new URL(window.location.href);
  url.hash = '';
  return url.toString();
};

// SEB calcula el hash con la URL con la que cargó la página, que después
// cambia al navegar dentro de la app. Se guarda la URL del momento en que
// aparece cada hash nuevo.
let claveActual = null;
let urlDeLaClave = null;

const registrarClave = () => {
  const configKey = seguridadSEB()?.configKey;
  if (configKey && configKey !== claveActual) {
    claveActual = configKey;
    urlDeLaClave = urlSinFragmento();
  }
};

registrarClave();

const estaEnSEB = () => {
  const userAgent = navigator.userAgent || '';
  return userAgent.includes('SEB') || userAgent.includes('SafeExamBrowser');
};

const ESPERA_MAXIMA_MS = 3000;
const INTERVALO_MS = 50;

// SEB para Windows inyecta la API JS de forma asíncrona al crear la página, así
// que el código de la app puede correr antes de que exista. Dentro de SEB se
// espera a que aparezca el hash antes del canje.
const esperarApiSEB = () => new Promise((resolve) => {
  const inicio = Date.now();
  const revisar = () => {
    if (seguridadSEB() || Date.now() - inicio >= ESPERA_MAXIMA_MS) {
      resolve();
    } else {
      setTimeout(revisar, INTERVALO_MS);
    }
  };
  revisar();
});

/**
 * SEB 3.0 para macOS e iOS completa la API JS recién después de llamar a
 * updateKeys(); desde la 3.1 ya viene cargada.
 */
export async function actualizarClavesSEB() {
  if (!seguridadSEB() && estaEnSEB()) {
    await esperarApiSEB();
  }

  const seguridad = seguridadSEB();
  if (!seguridad?.updateKeys || seguridad.configKey) {
    registrarClave();
    return;
  }

  await new Promise((resolve) => {
    const espera = setTimeout(resolve, 2000);
    seguridad.updateKeys(() => {
      clearTimeout(espera);
      registrarClave();
      resolve();
    });
  });
}

export function headersSEB() {
  registrarClave();
  if (!claveActual) return {};
  return {
    'X-SEB-Config-Key-Hash': claveActual,
    'X-SEB-Page-Url': urlDeLaClave,
  };
}
