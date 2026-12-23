import { useState, useEffect, useRef } from 'react';
import { getAttemptStatus } from '../services/api';

/**
 * Consulta periódicamente el estado del intento en el servidor, para enterarse
 * de acciones del profesor sin recargar: si cerró el examen para todos o si
 * habilitó la siguiente parte.
 *
 * @param {number|null} attemptId - Id del intento (no consulta si es null)
 * @param {Object} options
 * @param {number} options.intervalMs - Cada cuánto consultar
 * @param {Function} options.onClosed - Se llama una vez cuando el intento queda
 *   finalizado sin que el alumno lo haya entregado (cierre del profesor o fin
 *   del horario)
 * @returns {Object|null} Último estado recibido
 */
export const useAttemptStatus = (attemptId, { intervalMs = 15000, onClosed } = {}) => {
  const [status, setStatus] = useState(null);
  const onClosedRef = useRef(onClosed);
  const closedNotified = useRef(false);

  useEffect(() => {
    onClosedRef.current = onClosed;
  }, [onClosed]);

  useEffect(() => {
    if (!attemptId) return;

    let cancelled = false;
    // Si el servidor tarda (por ejemplo, mientras corrige al cerrar el examen),
    // no se lanza otra consulta hasta que vuelva la anterior.
    let consultando = false;

    const check = async () => {
      if (consultando) return;
      consultando = true;
      try {
        const data = await getAttemptStatus(attemptId);
        if (cancelled) return;
        setStatus(data);

        // Solo avisar cuando el servidor efectivamente entregó el intento. Con
        // examenCerrado y el intento todavía en curso no hubo entrega (por
        // ejemplo, ventana desactivada): se sigue consultando.
        if (data.estado === 'finalizado' && !closedNotified.current) {
          closedNotified.current = true;
          onClosedRef.current?.(data);
        }
      } catch (err) {
        // Un error de red puntual no debe sacar al alumno del examen
        console.error('Error consultando estado del intento:', err);
      } finally {
        consultando = false;
      }
    };

    check();
    const interval = setInterval(check, intervalMs);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [attemptId, intervalMs]);

  return status;
};

export default useAttemptStatus;
