/**
 * URL del backend. Único lugar donde se lee REACT_APP_BACKEND_URL: antes el
 * mismo `process.env.REACT_APP_BACKEND_URL || 'http://localhost:4000'` estaba
 * copiado en 8 archivos, y un build sin la variable apuntaba a localhost sin
 * avisar (hallazgo bajo del review). El fallback a localhost queda sólo para
 * desarrollo (`npm start`): `npm run build` falla si la variable no está
 * definida (ver scripts/verificarEntorno.js).
 */
export const API_BASE_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:4000';
