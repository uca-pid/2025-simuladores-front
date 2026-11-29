// El borrador del creador de exámenes tiene respuestas correctas y soluciones de
// referencia en texto plano. En una PC compartida (laboratorio) no puede verlo
// otra persona: se guarda por usuario y se borra al cerrar sesión.

const PREFIJO = 'examCreatorDraft';

/** Clave de localStorage del borrador de un usuario. */
export const claveBorradorExamen = (userId) => `${PREFIJO}:${userId}`;

/** Borra la clave fija de versiones anteriores, compartida entre usuarios. */
export const borrarBorradorLegado = () => {
  try {
    localStorage.removeItem(PREFIJO);
  } catch {
    // localStorage no disponible: no hay nada que borrar
  }
};

/** Borra los borradores de todos los usuarios (al cerrar sesión). */
export const borrarBorradoresDeExamen = () => {
  try {
    const claves = [];
    for (let i = 0; i < localStorage.length; i++) {
      const clave = localStorage.key(i);
      if (clave === PREFIJO || clave?.startsWith(`${PREFIJO}:`)) claves.push(clave);
    }
    claves.forEach(clave => localStorage.removeItem(clave));
  } catch {
    // localStorage no disponible: no hay nada que borrar
  }
};
