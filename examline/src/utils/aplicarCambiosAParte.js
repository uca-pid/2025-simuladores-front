/**
 * Aplica cambios a una parte del creador de exámenes sobre el estado más
 * reciente de la lista. `patch` es un objeto con los campos que cambian, o una
 * función que los calcula a partir de la parte actual (para cambios que llegan
 * después de un await, como una subida de archivos o la corrida de tests).
 *
 * @param {Array} partes - Lista actual de partes
 * @param {string} localId - Parte a modificar
 * @param {Object|Function} patch - Campos nuevos, o (parteActual) => campos nuevos
 * @returns {Array} Nueva lista de partes
 */
export const aplicarCambiosAParte = (partes, localId, patch) =>
  partes.map(p => {
    if (p.localId !== localId) return p;
    const cambios = typeof patch === 'function' ? patch(p) : patch;
    return { ...p, ...cambios };
  });

export default aplicarCambiosAParte;
