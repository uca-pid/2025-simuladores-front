// Réplica de la corrección automática del back (examAttempt.service.ts,
// prepareMultipleChoiceFinishData y evaluateProgrammingTestCases) para mostrar
// el desglose de la nota en la corrección manual. Si cambia allá, cambiar acá.

/** Puntos de una pregunta: el back usa `puntos || 1` (0 o vacío valen 1). */
export const puntosDePregunta = (pregunta) => pregunta?.puntos || 1;

/** Puntos de un test case: si no es un número mayor a 0, vale 1. */
export const puntosDeTestCase = (testCase) => {
  const puntos = Number(testCase?.puntos);
  return Number.isFinite(puntos) && puntos > 0 ? puntos : 1;
};

/**
 * Indica si la respuesta guardada (con índices reales de `opciones`) es
 * correcta para una pregunta auto-corregible.
 */
export const esRespuestaCorrecta = (pregunta, respuesta) => {
  const opciones = Array.isArray(pregunta.opciones) ? pregunta.opciones : [];

  switch (pregunta.tipo) {
    case 'fill_in_blank': {
      // Las primeras `correcta` opciones son las respuestas, en orden
      const cantidad = pregunta.correcta || 0;
      if (!Array.isArray(respuesta) || respuesta.length !== cantidad) return false;
      return respuesta.every((indice, i) => {
        const elegida = indice >= 0 && indice < opciones.length ? opciones[indice] : null;
        return String(elegida || '').trim() === String(opciones[i] || '').trim();
      });
    }
    case 'matching': {
      // El concepto i se empareja con la opción `correcta + i`
      const conceptos = pregunta.correcta || 0;
      if (!Array.isArray(respuesta) || respuesta.length !== conceptos) return false;
      return respuesta.every((indice, i) => indice === conceptos + i);
    }
    case 'short_answer': {
      const texto = String(respuesta || '').trim().toLowerCase();
      const aceptadas = opciones.map(o => String(o || '').trim().toLowerCase());
      return texto !== '' && aceptadas.includes(texto);
    }
    case 'numeric': {
      const [valorCorrecto, tolerancia] = opciones;
      // Number('') y Number(null) dan 0: en blanco es sin responder, no el valor 0
      if (respuesta === null || respuesta === undefined || String(respuesta).trim() === '') return false;
      const diferencia = Math.abs(Number(respuesta) - Number(valorCorrecto));
      return !isNaN(diferencia) && diferencia <= (Number(tolerancia) || 0);
    }
    case 'multiple_response': {
      const marcadas = Array.isArray(respuesta) ? [...respuesta].sort((a, b) => a - b) : [];
      const esperadas = Array.isArray(pregunta.correctas) ? [...pregunta.correctas].sort((a, b) => a - b) : [];
      return marcadas.length === esperadas.length && marcadas.every((v, i) => v === esperadas[i]);
    }
    default:
      return respuesta === pregunta.correcta;
  }
};
