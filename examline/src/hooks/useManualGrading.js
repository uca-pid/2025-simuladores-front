import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getAttemptProfessorView,
  getReferenceFiles,
  executeCodeForGrading,
  saveManualGrade,
} from '../services/api';

/**
 * Hook personalizado para gestionar la corrección manual de un intento de examen:
 * carga de los datos del intento (vista de profesor), carga de archivos de
 * referencia, ejecución de código del alumno y guardado de la calificación manual.
 *
 * @param {string} attemptId - Id del intento de examen a corregir
 * @returns {Object} Estado y funciones relacionadas con la corrección manual
 */
export const useManualGrading = (attemptId) => {
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(null);
  const [executing, setExecuting] = useState(false);
  const [executionResult, setExecutionResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [referenceFiles, setReferenceFiles] = useState([]);
  const [loadingReferenceFiles, setLoadingReferenceFiles] = useState(false);

  // La solución de referencia es del examen, no del intento: es la misma para
  // todos los alumnos. La cacheamos por examId para no volver a pedirla cada
  // vez que el profesor pasa de un alumno a otro del mismo examen.
  const referenceFilesCache = useRef(new Map());

  // Cada carga tiene un número: si el profesor pasa de alumno antes de que
  // llegue la respuesta, la respuesta vieja se descarta y no pisa al intento
  // que se está mostrando.
  const cargaActual = useRef(0);
  const [loadError, setLoadError] = useState(false);

  const loadAttemptDetails = useCallback(async () => {
    const carga = ++cargaActual.current;
    const vigente = () => carga === cargaActual.current;

    // Al cambiar de intento no se sigue mostrando el anterior mientras carga
    setAttempt(null);
    setLoadError(false);
    setExecutionResult(null);
    setLoading(true);

    try {
      const data = await getAttemptProfessorView(attemptId);
      if (!vigente()) return null;
      setAttempt(data);
      // No bloqueamos la pantalla esperando la solución de referencia: el
      // detalle del intento ya está listo para mostrarse.
      setLoading(false);

      if (data.exam.partes?.some(p => p.tipo === 'programming')) {
        const cached = referenceFilesCache.current.get(data.examId);
        if (cached) {
          setReferenceFiles(cached);
        } else {
          setReferenceFiles([]);
          setLoadingReferenceFiles(true);
          try {
            const refFiles = await getReferenceFiles(data.examId);
            referenceFilesCache.current.set(data.examId, refFiles || []);
            if (vigente() && refFiles && refFiles.length > 0) {
              setReferenceFiles(refFiles);
            }
          } catch (error) {
            console.error('Error loading reference files:', error);
          } finally {
            if (vigente()) setLoadingReferenceFiles(false);
          }
        }
      } else {
        setReferenceFiles([]);
      }

      return data;
    } catch (error) {
      console.error('Error loading attempt:', error);
      if (vigente()) {
        setLoadError(true);
        setLoading(false);
      }
      return null;
    }
  }, [attemptId]);

  useEffect(() => {
    loadAttemptDetails();
  }, [loadAttemptDetails]);

  const executeCode = async ({ code, language, filename, useCustomInput, customInput, testCases }) => {
    try {
      setExecuting(true);
      setExecutionResult(null);

      const result = await executeCodeForGrading({
        code,
        language,
        filename,
        examId: attempt?.examId,
        ...(useCustomInput && customInput && { customInput }),
        ...(!useCustomInput && testCases && { testCases }),
      });

      setExecutionResult(result);
    } catch (error) {
      console.error('Error executing code:', error);
      setExecutionResult({
        error: error.message || 'Error de conexión al ejecutar el código',
      });
    } finally {
      setExecuting(false);
    }
  };

  // Guarda en el intento que se está mostrando (attempt.id), no en el
  // attemptId pedido: si la carga no terminó o falló, no se guarda nada.
  const saveGrade = async (calificacionManual) => {
    if (!attempt || loading || loadError) return false;
    try {
      setSaving(true);
      await saveManualGrade(attempt.id, calificacionManual);
      return true;
    } catch (error) {
      console.error('Error saving grade:', error);
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    loading,
    loadError,
    attempt,
    executing,
    executionResult,
    setExecutionResult,
    saving,
    referenceFiles,
    loadingReferenceFiles,
    executeCode,
    saveGrade,
  };
};

export default useManualGrading;
