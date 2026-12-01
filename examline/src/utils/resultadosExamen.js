/**
 * Los exámenes ahora tienen partes (`exam.partes`, cada una con su tipo y sus
 * preguntas), pero esta pantalla se escribió para el modelo viejo de un solo
 * tipo (`exam.tipo` y `exam.preguntas`). Sin esto mostraba "0 de 0 preguntas
 * correctas" y "Este examen no tiene preguntas" en cualquier examen nuevo.
 * Se arma la vista vieja a partir de las partes: las preguntas de todas las
 * partes de preguntas juntas, y los datos de la parte de programación.
 */
export function normalizarResultados(data) {
  const partes = Array.isArray(data?.exam?.partes) ? data.exam.partes : [];
  if (partes.length === 0) return data;

  const preguntas = partes
    .filter(parte => parte.tipo !== 'programming')
    .flatMap(parte => parte.preguntas || []);
  const programacion = partes.find(parte => parte.tipo === 'programming');
  const soloProgramacion = preguntas.length === 0 && Boolean(programacion);

  return {
    ...data,
    tieneProgramacion: Boolean(programacion),
    esMixto: Boolean(programacion) && preguntas.length > 0,
    exam: {
      ...data.exam,
      preguntas,
      tipo: soloProgramacion ? 'programming' : 'multiple_choice',
      lenguajeProgramacion: programacion?.lenguajeProgramacion ?? data.exam.lenguajeProgramacion,
      enunciadoProgramacion: programacion?.enunciadoProgramacion ?? data.exam.enunciadoProgramacion,
      intellisenseHabilitado: programacion?.intellisenseHabilitado ?? data.exam.intellisenseHabilitado,
    },
  };
}

/** Texto del resumen de preguntas a partir de lo que corrigió el servidor. */
export function resumenPreguntas(preguntas) {
  const autoCorregibles = (preguntas || []).filter(p => p.resultadoAlumno && p.resultadoAlumno !== 'manual');
  const correctas = autoCorregibles.filter(p => p.resultadoAlumno === 'correcta').length;
  return `${correctas} de ${autoCorregibles.length} preguntas correctas`;
}

export const ETIQUETA_RESULTADO = {
  correcta: { texto: '✓ Correcta', clase: 'bg-success' },
  incorrecta: { texto: '✗ Incorrecta', clase: 'bg-danger' },
  sin_responder: { texto: 'Sin responder', clase: 'bg-secondary' },
  manual: { texto: 'Corrección del profesor', clase: 'bg-info' },
};
