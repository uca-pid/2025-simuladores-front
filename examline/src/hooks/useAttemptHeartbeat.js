import { useEffect } from 'react';
import { sendAttemptHeartbeat } from '../services/api';

const HEARTBEAT_INTERVAL_MS = 15000;

export const useAttemptHeartbeat = (attemptId, enabled = true) => {
  useEffect(() => {
    if (!attemptId || !enabled) return undefined;

    let cancelled = false;
    let sending = false;
    let interval;

    const sendHeartbeat = async () => {
      if (cancelled || sending) return;

      sending = true;
      try {
        await sendAttemptHeartbeat(attemptId);
      } catch (error) {
        if (error.status === 409) {
          cancelled = true;
          clearInterval(interval);
          return;
        }
        console.error('Error registrando actividad del intento:', error);
      } finally {
        sending = false;
      }
    };

    sendHeartbeat();
    interval = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [attemptId, enabled]);
};

export default useAttemptHeartbeat;
