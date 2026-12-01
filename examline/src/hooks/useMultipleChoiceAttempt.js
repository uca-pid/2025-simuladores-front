import { useState, useEffect, useCallback } from 'react';
import { getExamById, checkExamAttempt, startExamAttempt, advancePart, continuePart, saveDraftAnswers, exchangeSEBSession, getSEBExchangeCode } from '../services/api';
import { restaurarBorrador } from '../utils/restaurarBorrador';

const shuffled = (items) => {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
};

const REINTENTO_AUTOGUARDADO_MS = 5000;

/**
 * Hook personalizado para gestionar la toma de un examen NO de programación
 * (multiple_choice / otros tipos de pregunta: true_false, fill_in_blank, matching).
 *
 * Centraliza: validación de acceso (rol/windowId), carga del examen y del intento,
 * listas de opciones (ya mezcladas por el servidor), estado de respuestas del
 * estudiante (autoguardado en el servidor y en sessionStorage, y restaurado al
 * recargar) y el envío de finalización del intento.
 *
 * @param {string} examId - Id del examen
 * @param {string|null} windowId - Id de la ventana de examen (si aplica)
 * @param {Function} navigate - Función de navegación de react-router
 * @param {Object} options
 * @param {boolean} options.propExamId - Si viene de vista previa (no requiere windowId)
 * @param {Object|null} options.previewExam - Examen temporal para la vista de prueba SEB
 * @param {number} options.previewPartIndex - Parte que se está mostrando en la vista de prueba
 * @returns {Object} Estado y funciones relacionadas con el examen/intento
 */
export const useMultipleChoiceAttempt = (
  examId,
  windowId,
  navigate,
  { propExamId, previewExam, previewPartIndex = 0 } = {}
) => {
  const [exam, setExam] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [respuestas, setRespuestas] = useState({}); // { preguntaId: opcionIndex | opcionIndex[] }
  const [randomizedOptions, setRandomizedOptions] = useState({}); // { preguntaIndex: [{ texto, originalIndex }] }
  const [randomizedMatchingAnswers, setRandomizedMatchingAnswers] = useState({}); // { preguntaIndex: [{ texto, originalIndex }] }
  const [selectedMatchingConcepts, setSelectedMatchingConcepts] = useState({}); // { preguntaId: conceptoIndex | null }
  const [reloadIndex, setReloadIndex] = useState(0); // se incrementa para forzar un refetch (p.ej. tras continuar de parte)
  // Hasta restaurar las respuestas guardadas no se autoguarda: si no, el primer
  // autoguardado pisaría el borrador del servidor con un estado vacío o parcial
  const [borradorRestaurado, setBorradorRestaurado] = useState(false);
  // Estado del autoguardado en el servidor, para mostrarlo al alumno:
  // null (nada que guardar) | 'pendiente' | 'guardando' | 'guardado' | 'error'
  const [estadoAutoguardado, setEstadoAutoguardado] = useState(null);
  const [reintento, setReintento] = useState(0);

  // Parte actual del examen (el backend nunca expone preguntas de partes que no sean la actual)
  const part = exam?.partes?.[exam.currentPartIndex] || null;

  // Guardar una respuesta y persistirla en sessionStorage
  const updateRespuesta = useCallback((preguntaId, updater) => {
    setRespuestas(prev => {
      const nextValue = typeof updater === 'function' ? updater(prev[preguntaId]) : updater;
      const updated = { ...prev, [preguntaId]: nextValue };
      if (!previewExam) {
        sessionStorage.setItem(`exam_${examId}_respuestas`, JSON.stringify(updated));
      }
      return updated;
    });
  }, [examId, previewExam]);

  // Carga del examen + intento + listas de opciones
  useEffect(() => {
    if (!examId) return;

    const loadExamAndAttempt = async () => {
      try {
        setLoading(true);
        setBorradorRestaurado(false);
        if (previewExam) {
          const examData = { ...previewExam, currentPartIndex: previewPartIndex };
          const currentPart = examData.partes?.[previewPartIndex];
          const questions = currentPart?.preguntas || [];
          const randomized = {};
          const randomizedMatching = {};

          questions.forEach((question, index) => {
            if (!Array.isArray(question.opciones)) return;
            if (question.tipo === 'matching') {
              const answerOffset = question.correcta || 0;
              randomizedMatching[index] = shuffled(
                question.opciones.slice(answerOffset).map((text, optionIndex) => ({
                  texto: text,
                  originalIndex: answerOffset + optionIndex
                }))
              );
            } else if (!['short_answer', 'numeric', 'essay', 'file_upload'].includes(question.tipo)) {
              randomized[index] = shuffled(question.opciones.map((text, optionIndex) => ({
                texto: text,
                originalIndex: optionIndex
              })));
            }
          });

          setExam(examData);
          setAttempt(null);
          setRespuestas({});
          setSelectedMatchingConcepts({});
          setRandomizedOptions(randomized);
          setRandomizedMatchingAnswers(randomizedMatching);
          setLoading(false);
          return;
        }

        const sebExchange = getSEBExchangeCode();
        if (sebExchange) {
          await exchangeSEBSession(sebExchange);
          window.history.replaceState({}, '', `${window.location.pathname}?windowId=${windowId || ''}`);
        }
        const token = localStorage.getItem('token');

        // 🔒 Validación de seguridad - SIEMPRE bloquear profesores
        if (token) {
          try {
            const payload = JSON.parse(atob(token.split('.')[1]));

            if (payload.rol === 'professor' || payload.rol === 'system') {
              setError('Acceso no autorizado: Los profesores no pueden tomar exámenes');
              setLoading(false);
              return;
            }
          } catch (err) {
            console.error('Error validando token:', err);
          }
        }

        // Primero verificar si ya existe un intento
        try {
          const checkData = await checkExamAttempt(examId, windowId || '');

          if (checkData.hasAttempt && checkData.attempt.estado === 'finalizado') {
            setError('Ya has completado este examen');
            setLoading(false);
            return;
          }
        } catch (checkErr) {
          // Igual que el fetch original: si check falla, seguimos intentando crear/obtener el intento
          console.error('Error verificando intento existente:', checkErr);
        }

        // PRIMERO: Crear o obtener intento existente (para tener el orden randomizado)
        let attemptData;
        try {
          attemptData = await startExamAttempt({
            examId: parseInt(examId),
            examWindowId: windowId ? parseInt(windowId) : null
          });
        } catch (startErr) {
          setError(startErr.message || 'Error creando intento de examen');
          setLoading(false);
          return;
        }

        if (attemptData.estado === 'finalizado') {
          setError('Ya has completado este examen');
          setLoading(false);
          return;
        }

        // SEGUNDO: Cargar examen con las preguntas
        const examData = await getExamById(examId, windowId);

        const currentPart = examData.partes?.[examData.currentPartIndex];

        // Si la parte actual no es de múltiple choice, esta página no debe
        // renderizar nada: redirigir al lugar correcto según su tipo.
        if (currentPart && currentPart.tipo === 'programming') {
          const params = new URLSearchParams();
          if (windowId) params.append('windowId', windowId);
          navigate(`/programming-exam/${examId}?${params.toString()}`);
          return;
        }

        // TERCERO: Aplicar orden de preguntas ANTES de setear el estado (evita flash)
        let preguntasAMostrar = currentPart?.preguntas || [];

        if (attemptData.ordenPreguntas && Array.isArray(attemptData.ordenPreguntas)) {
          const ordenMap = new Map(preguntasAMostrar.map(p => [p.id, p]));
          preguntasAMostrar = attemptData.ordenPreguntas
            .map(id => ordenMap.get(id))
            .filter(p => p !== undefined);
        }

        if (currentPart) {
          currentPart.preguntas = preguntasAMostrar;
        }

        // CUARTO: Setear estados (ya con el orden correcto)
        setAttempt(attemptData);
        setExam(examData);

        // Las opciones ya vienen mezcladas por el servidor para este alumno (y en el
        // mismo orden al recargar): acá solo se arman las listas que usa la vista.
        // originalIndex es la posición mostrada, que el back traduce al corregir.
        if (preguntasAMostrar) {
          const randomized = {};
          const randomizedMatching = {};
          preguntasAMostrar.forEach((pregunta, index) => {
            if (pregunta.tipo === 'matching' && pregunta.opciones && Array.isArray(pregunta.opciones)) {
              const numConceptos = pregunta.correcta || 0;
              const respuestasOpciones = pregunta.opciones.slice(numConceptos);
              const respuestasConIndice = respuestasOpciones.map((texto, i) => ({
                texto,
                originalIndex: numConceptos + i
              }));
              randomizedMatching[index] = respuestasConIndice;
            } else if (pregunta.tipo === 'fill_in_blank' && pregunta.opciones && Array.isArray(pregunta.opciones)) {
              const opcionesConIndice = pregunta.opciones.map((texto, i) => ({
                texto,
                originalIndex: i
              }));
              randomized[index] = opcionesConIndice;
            } else if (
              pregunta.opciones && Array.isArray(pregunta.opciones) &&
              !['short_answer', 'numeric', 'essay', 'file_upload'].includes(pregunta.tipo)
            ) {
              const opcionesConIndice = pregunta.opciones.map((texto, i) => ({
                texto,
                originalIndex: i
              }));
              randomized[index] = opcionesConIndice;
            }
          });
          setRandomizedOptions(randomized);
          setRandomizedMatchingAnswers(randomizedMatching);

          // 🔹 Restaurar respuestas: el borrador del servidor (sobrevive a que SEB
          // se cuelgue o a cambiar de equipo) y, encima, lo de sessionStorage, que
          // en la misma sesión puede tener lo último que todavía no se autoguardó.
          const delServidor = restaurarBorrador(attemptData.respuestasBorrador, preguntasAMostrar, randomized, randomizedMatching);
          let deLaSesion = {};
          try {
            deLaSesion = JSON.parse(sessionStorage.getItem(`exam_${examId}_respuestas`) || '{}') || {};
          } catch {
            deLaSesion = {};
          }
          setRespuestas({ ...delServidor, ...deLaSesion });
        }
        setBorradorRestaurado(true);
      } catch (err) {
        console.error('Error cargando examen:', err);
        setExam(null);

        if (err.code === 'WINDOW_ID_REQUIRED') {
          setError('Acceso no autorizado: Se requiere inscripción válida');
        } else if (err.code === 'NOT_ENROLLED') {
          setError('No estás inscrito en esta ventana de examen');
        } else if (err.code === 'NOT_ENABLED') {
          setError('No estás habilitado para rendir este examen');
        } else if (err.code === 'EXAM_NOT_AVAILABLE') {
          setError('El examen no está disponible en este momento');
        } else if (err.code === 'EXAM_MISMATCH') {
          setError('La ventana no corresponde a este examen');
        } else {
          setError(err.message || 'Error de acceso al examen');
        }
      } finally {
        setLoading(false);
      }
    };

    loadExamAndAttempt();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId, windowId, reloadIndex, previewExam, previewPartIndex]);

  // Autoguardado en el servidor: si el profesor cierra el examen antes de que
  // el alumno entregue, se corrige lo que haya respondido hasta ese momento.
  // Si falla, se avisa en pantalla y se reintenta solo (`reintento` vuelve a
  // disparar el efecto), para que el alumno no crea que está guardado.
  useEffect(() => {
    if (!attempt || !borradorRestaurado || propExamId || !part || part.tipo !== 'multiple_choice' || exam?.partStatus !== 'en_curso') return;
    if (Object.keys(respuestas).length === 0) return;

    let cancelado = false;
    let timerReintento = null;
    setEstadoAutoguardado(prev => (prev === 'error' ? 'error' : 'pendiente'));

    const timeout = setTimeout(async () => {
      setEstadoAutoguardado(prev => (prev === 'error' ? 'error' : 'guardando'));
      try {
        await saveDraftAnswers(attempt.id, buildFinishBody());
        if (!cancelado) setEstadoAutoguardado('guardado');
      } catch (err) {
        console.error('Error autoguardando respuestas:', err);
        if (cancelado) return;
        setEstadoAutoguardado('error');
        timerReintento = setTimeout(() => setReintento(n => n + 1), REINTENTO_AUTOGUARDADO_MS);
      }
    }, 1500);

    return () => {
      cancelado = true;
      clearTimeout(timeout);
      clearTimeout(timerReintento);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [respuestas, attempt, part, borradorRestaurado, reintento]);

  // Construye el body de finalización a partir de las respuestas actuales
  const buildFinishBody = useCallback(() => {
    if (!part || part.tipo !== 'multiple_choice') {
      return {};
    }

    const respuestasFinales = {};
    Object.keys(respuestas).forEach(preguntaId => {
      const preguntaIndex = part.preguntas.findIndex(p => p.id === parseInt(preguntaId));
      if (preguntaIndex === -1) return;

      const pregunta = part.preguntas[preguntaIndex];
      const respuesta = respuestas[preguntaId];

      if (pregunta.tipo === 'fill_in_blank' && Array.isArray(respuesta)) {
        respuestasFinales[preguntaId] = respuesta.map(randomIndex =>
          randomizedOptions[preguntaIndex][randomIndex].originalIndex
        );
      } else if (pregunta.tipo === 'multiple_response' && Array.isArray(respuesta)) {
        // Array de índices (posiciones randomizadas) marcados por el alumno -> índices originales
        respuestasFinales[preguntaId] = respuesta.map(randomIndex =>
          randomizedOptions[preguntaIndex][randomIndex].originalIndex
        );
      } else if (pregunta.tipo === 'matching' && Array.isArray(respuesta)) {
        respuestasFinales[preguntaId] = respuesta.map(randomizedAnswerIndex =>
          randomizedMatchingAnswers[preguntaIndex][randomizedAnswerIndex].originalIndex
        );
      } else if (['short_answer', 'numeric', 'essay', 'file_upload'].includes(pregunta.tipo)) {
        // Texto libre / valor numérico / URL de archivo: se envía tal cual, sin
        // traducir índices de opciones randomizadas (no aplica a estos tipos).
        respuestasFinales[preguntaId] = respuesta;
      } else {
        if (randomizedOptions[preguntaIndex]) {
          respuestasFinales[preguntaId] = randomizedOptions[preguntaIndex][respuesta].originalIndex;
        } else {
          respuestasFinales[preguntaId] = respuesta;
        }
      }
    });

    return respuestasFinales;
  }, [part, respuestas, randomizedOptions, randomizedMatchingAnswers]);

  // Cierra la parte actual (avanza a la siguiente, o finaliza el intento si era
  // la última). La respuesta indica si hay que esperar a "continuar" o si el
  // intento completo ya quedó finalizado.
  const finishAttempt = useCallback(async () => {
    const respuestasFinales = buildFinishBody();
    const response = await advancePart(attempt.id, respuestasFinales);

    if (response.estado === 'finalizado') {
      // Limpiar sessionStorage al completar el examen
      const examKey = `exam_${examId}_windowId`;
      sessionStorage.removeItem(examKey);
      sessionStorage.removeItem(`exam_${examId}_respuestas`);
    }

    return response;
  }, [attempt, buildFinishBody, examId]);

  // Confirma el paso a la siguiente parte tras el estado "esperando_continuar"
  // y fuerza un refetch del examen (que puede redirigir a la vista correcta
  // según el tipo de la nueva parte actual).
  const continueToNextPart = useCallback(async (codigo) => {
    const response = await continuePart(attempt.id, codigo);
    sessionStorage.removeItem(`exam_${examId}_respuestas`);
    setRespuestas({});
    setReloadIndex(prev => prev + 1);
    return response;
  }, [attempt, examId]);

  return {
    exam,
    part,
    attempt,
    loading,
    setLoading,
    error,
    setError,
    submitting,
    setSubmitting,
    respuestas,
    setRespuestas,
    updateRespuesta,
    estadoAutoguardado,
    randomizedOptions,
    randomizedMatchingAnswers,
    selectedMatchingConcepts,
    setSelectedMatchingConcepts,
    finishAttempt,
    continueToNextPart
  };
};

export default useMultipleChoiceAttempt;
