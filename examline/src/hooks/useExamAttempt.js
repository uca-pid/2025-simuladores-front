import { useState, useCallback, useEffect } from 'react';
import { getExamById, checkExamAttempt, startExamAttempt, continuePart, exchangeSEBSession, getSEBExchangeCode } from '../services/api';

/**
 * Hook personalizado para gestionar la carga del examen y el intento de programación
 * Centraliza la lógica de: validación de acceso (rol/windowId), obtención del examen,
 * obtención o creación del intento y el código inicial asociado.
 *
 * @param {string} examId - Id del examen
 * @param {string|null} windowId - Id de la ventana de examen (si aplica)
 * @param {Function} navigate - Función de navegación de react-router
 * @returns {Object} Estado y setters relacionados con el examen/intento
 */
export const useExamAttempt = (
  examId,
  windowId,
  navigate,
  { previewExam, previewPartIndex = 0 } = {}
) => {
  const [exam, setExam] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadIndex, setReloadIndex] = useState(0);

  // Función para obtener el examen
  const fetchExam = useCallback(async () => {
    try {
      const examData = await getExamById(examId, windowId);
      const currentPart = examData.partes?.[examData.currentPartIndex];

      if (currentPart && currentPart.tipo !== 'programming') {
        // La parte actual no es de programación: redirigir a la vista correcta
        const params = new URLSearchParams();
        if (windowId) params.append('windowId', windowId);
        navigate(`/exam-attempt/${examId}?${params.toString()}`);
        return;
      }

      // Aplanar los campos de la parte actual sobre el examen para no romper
      // el resto del componente, que sigue leyendo exam.enunciadoProgramacion,
      // exam.lenguajeProgramacion, etc. directamente.
      const merged = currentPart ? { ...examData, ...currentPart } : examData;
      setExam(merged);
      setCode(merged.codigoInicial || '');
    } catch (err) {
      console.error('Error fetching exam:', err);
      setError(err.message || 'Error cargando examen');
    }
  }, [examId, windowId, navigate]);

  // Función para obtener o crear intento
  const fetchOrCreateAttempt = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');

      // 🔒 Validación de seguridad - SIEMPRE bloquear profesores
      if (token) {
        try {
          const payload = JSON.parse(atob(token.split('.')[1]));

          // SIEMPRE bloquear a profesores - no pueden tomar exámenes
          if (payload.rol === 'professor' || payload.rol === 'system') {
            setError('Acceso no autorizado: Los profesores no pueden tomar exámenes');
            setLoading(false);
            return;
          }
        } catch (err) {
          console.error('Error validando token:', err);
        }
      }

      // Verificar si ya existe un intento
      const checkData = await checkExamAttempt(examId, windowId);

      if (checkData.hasAttempt) {
        const existingAttempt = checkData.attempt;
        setAttempt(existingAttempt);

        // Si ya hay código guardado, cargarlo
        if (existingAttempt.codigoProgramacion) {
          setCode(existingAttempt.codigoProgramacion);
        }

        // Si el intento ya está finalizado, volver a sus exámenes (no hay ruta de
        // resultados: /exam-attempts/:id/results caía en el comodín y mandaba a /login)
        if (existingAttempt.estado === 'finalizado') {
          // Limpiar windowId del sessionStorage
          const examKey = `exam_${examId}_windowId`;
          sessionStorage.removeItem(examKey);

          navigate('/student-exam', { replace: true });
          return;
        }
      } else {
        // Crear nuevo intento
        const createData = await startExamAttempt({
          examId: parseInt(examId),
          examWindowId: windowId ? parseInt(windowId) : null
        });
        setAttempt(createData);
      }
    } catch (err) {
      console.error('Error with exam attempt:', err);
      // El cliente de la API usa fetch y lanza Error con el motivo en `message`
      // (por ejemplo, ventana cerrada); err.response no existe.
      setError(err.message || 'Error iniciando examen');
    }
  }, [examId, windowId, navigate]);

  // Efecto para cargar datos iniciales
  useEffect(() => {
    const sebExchange = getSEBExchangeCode();
    const initialize = async () => {
      if (previewExam) {
        const currentPart = previewExam.partes?.[previewPartIndex];
        if (!currentPart) {
          setError('No se encontró la parte seleccionada para la vista previa');
          setLoading(false);
          return;
        }
        setExam({
          ...previewExam,
          ...currentPart,
          partes: previewExam.partes,
          currentPartIndex: previewPartIndex
        });
        setCode(currentPart.codigoInicial || '');
        setAttempt(null);
        setError(null);
        setLoading(false);
        return;
      }

      if (sebExchange) {
        try {
          await exchangeSEBSession(sebExchange);
          window.history.replaceState({}, '', `${window.location.pathname}?windowId=${windowId || ''}`);
        } catch (err) {
          console.error('Error intercambiando la sesión SEB:', err);
          setError(err.message || 'No se pudo validar la sesión de Safe Exam Browser');
          setLoading(false);
          return;
        }
      }

    // 🔒 Validación de seguridad - SIEMPRE bloquear profesores
    const token = localStorage.getItem('token');
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));

        // SIEMPRE bloquear a profesores y system - no pueden tomar exámenes
        if (payload.rol === 'professor' || payload.rol === 'system') {
          setError('Acceso no autorizado: Los profesores no pueden tomar exámenes');
          setLoading(false);
          return;
        }

        // Bloquear a estudiantes sin windowId válido
        if (payload.rol === 'student' && !windowId) {
          setError('Acceso no autorizado: Debes acceder desde tus inscripciones');
          setLoading(false);
          return;
        }
      } catch (err) {
        console.error('Error validando token:', err);
        setError('Token inválido');
        setLoading(false);
        return;
      }
    }

    const loadData = async () => {
      setLoading(true);
      await fetchExam();
      await fetchOrCreateAttempt();
      setLoading(false);
    };

    await loadData();
    };
    initialize();
  }, [fetchExam, fetchOrCreateAttempt, windowId, reloadIndex, previewExam, previewPartIndex]);

  // Confirma el paso a la siguiente parte tras "esperando_continuar" y
  // fuerza un refetch (que puede redirigir si la nueva parte no es de programación).
  const continueToNextPart = useCallback(async (codigo) => {
    if (!attempt) return;
    const response = await continuePart(attempt.id, codigo);
    setReloadIndex(prev => prev + 1);
    return response;
  }, [attempt]);

  return {
    exam,
    attempt,
    setAttempt,
    code,
    setCode,
    loading,
    setLoading,
    error,
    setError,
    continueToNextPart
  };
};

export default useExamAttempt;
