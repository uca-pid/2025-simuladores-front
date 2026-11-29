const STORAGE_KEY = 'sebExamDiagnostic';

const getStage = (pathname) => {
  if (pathname === '/exam-start/exchange') return 'Intercambio de sesión SEB';
  if (pathname.startsWith('/exam-start/download/')) return 'Generación del archivo SEB';
  if (pathname.startsWith('/exams/')) return 'Carga del examen';
  if (pathname.startsWith('/exam-attempts/check/')) return 'Verificación del intento';
  if (pathname === '/exam-attempts/start') return 'Inicio del intento';
  return 'Solicitud al servidor';
};

export const recordSEBExamDiagnostic = (response, message) => {
  let pathname = 'desconocida';
  try {
    pathname = new URL(response.url, window.location.origin).pathname;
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
    status: response.status || null,
    message: String(message || 'Error sin mensaje').slice(0, 300),
  };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(diagnostic));
  return diagnostic;
};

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
