import React, { useEffect, useRef, useState } from 'react';

const formatear = (ms) => {
  const totalSegundos = Math.max(0, Math.floor(ms / 1000));
  const horas = Math.floor(totalSegundos / 3600);
  const minutos = Math.floor((totalSegundos % 3600) / 60);
  const segundos = totalSegundos % 60;
  const dosDigitos = (n) => String(n).padStart(2, '0');
  return horas > 0
    ? `${horas}:${dosDigitos(minutos)}:${dosDigitos(segundos)}`
    : `${dosDigitos(minutos)}:${dosDigitos(segundos)}`;
};

/**
 * Tiempo restante del examen para el alumno. `finAt` y `serverNow` vienen de
 * GET /exam-attempts/:id/status: el fin ya incluye sus minutos extra y se
 * actualiza en cada consulta, y `serverNow` corrige la diferencia entre el
 * reloj del alumno y el del servidor. No muestra nada en ventanas sin tiempo.
 *
 * @param {string|null} finAt - Fin del examen (ISO) o null
 * @param {string} serverNow - Hora del servidor (ISO) al responder el estado
 * @param {Function} onExpire - Se llama una vez cuando el tiempo llega a 0
 */
const ExamCountdown = ({ finAt, serverNow, onExpire }) => {
  const [restanteMs, setRestanteMs] = useState(null);
  const onExpireRef = useRef(onExpire);
  const expiredNotified = useRef(false);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!finAt) {
      setRestanteMs(null);
      return;
    }

    // Diferencia entre el reloj del servidor y el local, medida al recibir el estado
    const desfase = serverNow ? new Date(serverNow).getTime() - Date.now() : 0;
    const fin = new Date(finAt).getTime();

    const actualizar = () => {
      const restante = fin - (Date.now() + desfase);
      setRestanteMs(restante);
      if (restante <= 0 && !expiredNotified.current) {
        expiredNotified.current = true;
        onExpireRef.current?.();
      } else if (restante > 0) {
        // Si el profesor dio más tiempo después de vencer, volver a avisar al próximo vencimiento
        expiredNotified.current = false;
      }
    };

    actualizar();
    const interval = setInterval(actualizar, 1000);
    return () => clearInterval(interval);
  }, [finAt, serverNow]);

  if (restanteMs === null) return null;

  const terminado = restanteMs <= 0;
  const color = terminado || restanteMs <= 60 * 1000
    ? 'bg-danger text-white'
    : restanteMs <= 5 * 60 * 1000
      ? 'bg-warning text-dark'
      : 'bg-secondary text-white';

  return (
    <span className={`badge ${color}`} role="timer" aria-live="off" title="Tiempo restante para entregar">
      <i className="fas fa-hourglass-half me-1"></i>
      {terminado ? 'Tiempo terminado' : `Tiempo restante ${formatear(restanteMs)}`}
    </span>
  );
};

export default ExamCountdown;
