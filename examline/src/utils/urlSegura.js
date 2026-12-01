/**
 * Devuelve la URL sólo si es http: o https: (ticket #52). Cualquier otro
 * esquema (javascript:, data:, vbscript:...) o un valor que no sea una URL
 * absoluta devuelve null, para no navegar ni ejecutar código a partir de un
 * parámetro que puede venir en un link armado por otro.
 */
export function urlHttpSegura(valor) {
  if (typeof valor !== "string" || !valor.trim()) return null;
  try {
    const url = new URL(valor.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}
