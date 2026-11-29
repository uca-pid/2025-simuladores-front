const TIPOS_TEXTO_LIBRE = ['short_answer', 'numeric', 'essay', 'file_upload'];
const TIPOS_CON_LISTA = ['fill_in_blank', 'multiple_response'];

/** Posición en la lista que muestra la vista para un índice guardado, o -1. */
const posicionEnLista = (lista, indiceGuardado) =>
  Array.isArray(lista) ? lista.findIndex(opcion => opcion.originalIndex === indiceGuardado) : -1;

/**
 * Convierte el borrador guardado en el servidor (`respuestasBorrador`, en el
 * formato que arma `buildFinishBody`: { preguntaId: índice | índice[] | texto })
 * al estado `respuestas` de la vista, que usa posiciones dentro de
 * `randomizedOptions` / `randomizedMatchingAnswers`. Es la conversión inversa
 * de `buildFinishBody`. Descarta las respuestas de preguntas que no están en
 * la parte o que no se pueden ubicar en las opciones.
 *
 * @param {Object|null} borrador - respuestasBorrador del intento
 * @param {Array} preguntas - Preguntas de la parte, en el orden en que se muestran
 * @param {Object} randomizedOptions - { preguntaIndex: [{ texto, originalIndex }] }
 * @param {Object} randomizedMatchingAnswers - { preguntaIndex: [{ texto, originalIndex }] }
 * @returns {Object} respuestas para la vista: { preguntaId: posición | posición[] | texto }
 */
export const restaurarBorrador = (borrador, preguntas, randomizedOptions, randomizedMatchingAnswers) => {
  if (!borrador || typeof borrador !== 'object' || Array.isArray(borrador)) return {};

  const respuestas = {};
  Object.entries(borrador).forEach(([preguntaId, valor]) => {
    const preguntaIndex = preguntas.findIndex(p => p.id === parseInt(preguntaId));
    if (preguntaIndex === -1 || valor === null || valor === undefined) return;
    const pregunta = preguntas[preguntaIndex];

    if (TIPOS_TEXTO_LIBRE.includes(pregunta.tipo)) {
      respuestas[preguntaId] = valor;
    } else if (pregunta.tipo === 'matching' || TIPOS_CON_LISTA.includes(pregunta.tipo)) {
      if (!Array.isArray(valor)) return;
      const lista = pregunta.tipo === 'matching'
        ? randomizedMatchingAnswers[preguntaIndex]
        : randomizedOptions[preguntaIndex];
      const posiciones = valor.map(indice => posicionEnLista(lista, indice));
      // matching guarda una respuesta por concepto: un concepto sin conectar se
      // deja como hueco del array (igual que la vista), no como null
      if (pregunta.tipo === 'matching') {
        const conexiones = [];
        posiciones.forEach((posicion, concepto) => {
          if (posicion !== -1) conexiones[concepto] = posicion;
        });
        respuestas[preguntaId] = conexiones;
      } else if (posiciones.every(p => p !== -1)) {
        respuestas[preguntaId] = posiciones;
      }
    } else if (randomizedOptions[preguntaIndex]) {
      const posicion = posicionEnLista(randomizedOptions[preguntaIndex], valor);
      if (posicion !== -1) respuestas[preguntaId] = posicion;
    } else {
      respuestas[preguntaId] = valor;
    }
  });

  return respuestas;
};

export default restaurarBorrador;
