const STORAGE_KEY = 'sebExamDiagnostic';

export const createSEBExamRequestId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const randomValue = Math.floor(Math.random() * 16);
    return (character === 'x' ? randomValue : (randomValue & 0x3) | 0x8).toString(16);
  });

const getStage = (pathname) => {
  if (pathname === '/exam-start/exchange') return 'Intercambio de sesión SEB';
  if (pathname.startsWith('/exam-start/download/')) return 'Generación del archivo SEB';
  if (pathname.startsWith('/exams/')) return 'Carga del examen';
  if (pathname.startsWith('/exam-attempts/check/')) return 'Verificación del intento';
  if (pathname === '/exam-attempts/start') return 'Inicio del intento';
  return 'Solicitud al servidor';
};

export const recordSEBExamRequestDiagnostic = (url, status, message, requestId) => {
  let pathname = 'desconocida';
  try {
    pathname = new URL(url, window.location.origin).pathname;
  } catch {
    pathname = 'desconocida';
  }
  if (
    pathname !== '/exam-start/exchange' &&
    !pathname.startsWith('/exam-start/download/') &&
    !pathname.startsWith('/exams/') &&
    !pathname.startsWith('/exam-attempts/')
  ) {
    return null;
  }

  const diagnostic = {
    stage: getStage(pathname),
    path: pathname.replace(/\d+/g, ':id'),
    status: status || null,
    occurredAt: new Date().toISOString(),
    ...(requestId ? { requestId } : {}),
    message: String(message || 'Error sin mensaje').slice(0, 300),
  };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(diagnostic));
  return diagnostic;
};

export const recordSEBExamDiagnostic = (response, message, requestId) =>
  recordSEBExamRequestDiagnostic(
    response.url,
    response.status,
    message,
    response.headers?.get?.('X-Request-ID') || requestId
  );

export const readSEBExamDiagnostic = () => {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  if (!stored) return null;

  try {
    const diagnostic = JSON.parse(stored);
    if (
      typeof diagnostic.stage !== 'string' ||
      typeof diagnostic.path !== 'string' ||
      typeof diagnostic.message !== 'string'
    ) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return diagnostic;
  } catch {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
};

export const clearSEBExamDiagnostic = () => {
  sessionStorage.removeItem(STORAGE_KEY);
};
