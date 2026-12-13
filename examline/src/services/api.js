import { clearSEBExamDiagnostic, recordSEBExamDiagnostic } from '../utils/sebExamDiagnostic';
import { actualizarClavesSEB, headersSEB } from '../utils/clavesSEB';

// Exportar API_BASE_URL para uso en otros componentes
import { API_BASE_URL } from '../config/backend';

export { API_BASE_URL };

// Helper function to get auth headers
const getAuthHeaders = () => {
  const token = localStorage.getItem('token');

  return {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` }),
    ...headersSEB()
  };
};

// Guarda la sesión y avisa a AuthContext, que si no solo lee localStorage al
// montar y no arma el timer de renovación del token nuevo (ticket #73)
export const SESION_ACTUALIZADA = 'sesion-actualizada';
const guardarSesion = (token, user) => {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
  window.dispatchEvent(new Event(SESION_ACTUALIZADA));
};

// Evita disparar varias renovaciones de token en paralelo si varias llamadas
// fallan por la sesión al mismo tiempo: todas comparten el mismo intento.
let refreshAttempt = null;

const trySilentRefresh = () => {
  if (!refreshAttempt) {
    refreshAttempt = (async () => {
      const currentToken = localStorage.getItem('token');
      if (!currentToken) return false;
      try {
        // Fetch directo (no pasa por handleResponse) para no generar un
        // bucle si la propia renovación también devuelve 401/403.
        const res = await fetch(`${API_BASE_URL}/users/refresh-token`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${currentToken}`,
            'Content-Type': 'application/json',
          },
        });
        if (!res.ok) return false;
        const data = await res.json();
        guardarSesion(data.token, data.user);
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshAttempt = null;
    });
  }
  return refreshAttempt;
};

// Helper function to handle API responses
const handleResponse = async (response) => {
  if (response.status === 401 || response.status === 403) {
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    // Solo los errores de sesión (token vencido, inválido o ausente) tienen
    // que ver con la sesión. Un 403 de negocio ("No estás inscrito", ventana
    // cerrada, SEB, sin permisos) no se arregla renovando el token: se muestra
    // el motivo que mandó el back con su code.
    const esErrorDeSesion = ['INVALID_TOKEN', 'NO_TOKEN', 'NOT_AUTHENTICATED'].includes(data?.code);

    // Antes de cerrar la sesión, intentar renovar el token una vez. Si la
    // renovación funciona, solo falla esta acción puntual, que puede
    // reintentarse, en vez de redirigir a /login.
    const esLlamadaDeRefresh = response.url && response.url.includes('/refresh-token');
    if (esErrorDeSesion && !esLlamadaDeRefresh) {
      const renovado = await trySilentRefresh();
      if (renovado) {
        const error = new Error('La sesión se renovó automáticamente, reintentá la acción.');
        error.status = response.status;
        error.code = 'SESSION_RENEWED_RETRY';
        throw error;
      }
    }

    if (!data) {
      // Si no se puede parsear el JSON, crear error con mensaje apropiado
      const errorMessage = response.status === 403
        ? 'No está autorizado para ver este recurso'
        : `HTTP error! status: ${response.status}`;
      recordSEBExamDiagnostic(response, errorMessage);
      const error = new Error(errorMessage);
      error.status = response.status;
      throw error;
    }

    recordSEBExamDiagnostic(response, data.error || `HTTP ${response.status}`);

    if (esErrorDeSesion) {
      console.log('Token expirado detectado en respuesta API, limpiando sesión...');
      localStorage.removeItem('token');
      localStorage.removeItem('user');

      // Redirigir al login si no estamos ya ahí
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }

    // Mensaje más específico para errores 403
    let errorMessage = data.error;
    if (!errorMessage && response.status === 403) {
      errorMessage = 'No está autorizado para ver este recurso';
    }

    const error = new Error(errorMessage || `HTTP error! status: ${response.status}`);
    error.status = response.status;
    error.code = data.code;
    throw error;
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      `El backend devolvió una respuesta no JSON (HTTP ${response.status}, ${contentType || 'tipo desconocido'}). ` +
      `Verificá que esté activo en ${API_BASE_URL}.`
    );
  }

  const data = await response.json();
  
  if (!response.ok) {
    recordSEBExamDiagnostic(response, data.error || `HTTP error! status: ${response.status}`);
    const error = new Error(data.error || `HTTP error! status: ${response.status}`);
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  
  return data;
};

const pendingSEBExchanges = new Map();
const pendingSEBDownloads = new Map();

export const getSEBExchangeCode = () => {
  const queryCode = new URLSearchParams(window.location.search).get('sebExchange');
  if (queryCode) return queryCode;

  const pathMatch = window.location.pathname.match(
    /^\/(?:exam-attempt|programming-exam)\/\d+\/seb\/\d+\/([a-f0-9]{64})\/?$/i
  );
  return pathMatch?.[1] || null;
};

const ensureSEBSession = async () => {
  await actualizarClavesSEB();
  const code = getSEBExchangeCode();
  if (code) {
    await exchangeSEBSession(code);
  }
};

export async function createSEBDownload(examId, windowId, token) {
  const key = `${examId}:${windowId}`;
  const pendingDownload = pendingSEBDownloads.get(key);
  if (pendingDownload) return pendingDownload;

  const download = (async () => {
    const res = await fetch(`${API_BASE_URL}/exam-start/download/${examId}/${windowId}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    return await handleResponse(res);
  })();

  pendingSEBDownloads.set(key, download);
  try {
    return await download;
  } finally {
    if (pendingSEBDownloads.get(key) === download) {
      pendingSEBDownloads.delete(key);
    }
  }
}

export async function exchangeSEBSession(code) {
  const pendingExchange = pendingSEBExchanges.get(code);
  if (pendingExchange) return pendingExchange;

  const exchange = (async () => {
    clearSEBExamDiagnostic();
    await actualizarClavesSEB();
    const res = await fetch(`${API_BASE_URL}/exam-start/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headersSEB() },
      body: JSON.stringify({ code }),
    });
    const data = await handleResponse(res);
    // El canje devuelve el usuario con `id`; el resto de la app usa `userId`
    const { id, ...user } = data.user || {};
    guardarSesion(data.token, { ...user, userId: data.user?.userId ?? id });
    // quitURL de la ventana, la misma del .seb, para poder salir de SEB (#74)
    if (data.quitUrl) sessionStorage.setItem('sebQuitUrl', data.quitUrl);
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.get('sebExchange') === code) {
      currentUrl.searchParams.delete('sebExchange');
    }
    currentUrl.pathname = currentUrl.pathname.replace(/\/seb\/\d+\/[a-f0-9]{64}\/?$/i, '');
    window.history.replaceState({}, '', `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`);
    return data;
  })();

  pendingSEBExchanges.set(code, exchange);
  try {
    return await exchange;
  } finally {
    if (pendingSEBExchanges.get(code) === exchange) {
      pendingSEBExchanges.delete(code);
    }
  }
}

// Auth endpoints
export async function loginUser({ email, password }) {
  try {
    // La contraseña viaja tal cual por HTTPS y se hashea sólo en el back
    const res = await fetch(`${API_BASE_URL}/users/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function signupUser({ nombre, email, password }) {
  try {
    const res = await fetch(`${API_BASE_URL}/users/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre, email, password }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function forgotPassword({ email }) {
  try {
    const res = await fetch(`${API_BASE_URL}/users/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function resetPassword({ token, password, email = "" }) {
  try {
    // La contraseña va en claro, como en login/signup: el back valida que sea
    // segura y la hashea. El email es para que el back verifique que el link
    // es de esa cuenta.
    const res = await fetch(`${API_BASE_URL}/users/reset-password/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, email: email.trim() }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function refreshToken() {
  try {
    const res = await fetch(`${API_BASE_URL}/users/refresh-token`, {
      method: "POST",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function getCurrentUser() {
  try {
    const res = await fetch(`${API_BASE_URL}/users/me`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function getUserById(id) {
  try {
    const res = await fetch(`${API_BASE_URL}/users/${id}`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function updateUser(id, userData) {
  try {
    // Las contraseñas (actual y nueva) viajan tal cual por HTTPS y se hashean sólo en el back
    const res = await fetch(`${API_BASE_URL}/users/${id}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(userData),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Exam endpoints
export async function createExam(examData) {
  try {
    // Extraer archivos de referencia si existen
    const { referenceFiles, ...examDataWithoutFiles } = examData;
    
    const res = await fetch(`${API_BASE_URL}/exams/create`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(examDataWithoutFiles),
    });

    const createdExam = await handleResponse(res);
    
    // Si hay archivos de referencia y el examen se creó correctamente, guardarlos
    if (referenceFiles && referenceFiles.length > 0 && createdExam.id) {
      try {
        await saveReferenceFiles(createdExam.id, referenceFiles);
      } catch (fileError) {
        console.error('Error guardando archivos de referencia:', fileError);
        // No fallar la creación del examen si falla el guardado de archivos
      }
    }
    
    return createdExam;
  } catch (err) {
    throw err;
  }
}

export async function uploadEnunciado(file) {
  try {
    const token = localStorage.getItem('token');
    const formData = new FormData();
    formData.append('archivo', file);

    const res = await fetch(`${API_BASE_URL}/exams/upload-enunciado`, {
      method: "POST",
      headers: {
        ...(token && { 'Authorization': `Bearer ${token}` })
        // No seteamos Content-Type: el browser lo define con el boundary correcto para FormData
      },
      body: formData,
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function uploadQuestionImage(file) {
  try {
    const token = localStorage.getItem('token');
    const formData = new FormData();
    formData.append('archivo', file);

    const res = await fetch(`${API_BASE_URL}/exams/upload-question-image`, {
      method: "POST",
      headers: {
        ...(token && { 'Authorization': `Bearer ${token}` })
      },
      body: formData,
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function uploadAnswerFile(file, attemptId) {
  try {
    const token = localStorage.getItem('token');
    const formData = new FormData();
    formData.append('archivo', file);
    formData.append('attemptId', attemptId);

    const res = await fetch(`${API_BASE_URL}/exam-attempts/upload-answer-file`, {
      method: "POST",
      headers: {
        ...(token && { 'Authorization': `Bearer ${token}` }),
        ...headersSEB()
      },
      body: formData,
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function uploadDataset(file) {
  try {
    const token = localStorage.getItem('token');
    const formData = new FormData();
    formData.append('archivo', file);

    const res = await fetch(`${API_BASE_URL}/exams/upload-dataset`, {
      method: "POST",
      headers: {
        ...(token && { 'Authorization': `Bearer ${token}` })
      },
      body: formData,
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function getExams() {
  try {
    const res = await fetch(`${API_BASE_URL}/exams`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function getQuestionBank() {
  try {
    const res = await fetch(`${API_BASE_URL}/question-bank`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function saveQuestionToBank(question) {
  try {
    const res = await fetch(`${API_BASE_URL}/question-bank`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(question),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function getExamById(examId, windowId = null) {
  try {
    await ensureSEBSession();
    let url = `${API_BASE_URL}/exams/${examId}`;
    
    // 🔒 Agregar windowId para validación de seguridad si se proporciona
    if (windowId) {
      url += `?windowId=${windowId}`;
    }
    
    const res = await fetch(url, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function updateExam(examId, payload) {
  try {
    const res = await fetch(`${API_BASE_URL}/exams/${examId}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });

    // El caso 409 (contenido rechazado por intentos existentes) es una
    // respuesta parcial válida que el llamador debe inspeccionar, no un error.
    if (res.status === 409) {
      return await res.json();
    }

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function deleteExam(examId) {
  try {
    const res = await fetch(`${API_BASE_URL}/exams/${examId}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Exam window endpoints
export async function getExamWindowsProfesor() {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-windows/profesor`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function createExamWindow(payload) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-windows`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function updateExamWindow(windowId, payload) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-windows/${windowId}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function toggleExamWindowActive(windowId) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-windows/${windowId}/toggle-active`, {
      method: "PATCH",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Cierra el examen para todos: finaliza los intentos en curso con lo que tengan guardado.
export async function closeExamWindow(windowId) {
  const res = await fetch(`${API_BASE_URL}/exam-windows/${windowId}/cerrar`, {
    method: "POST",
    headers: getAuthHeaders(),
  });

  return await handleResponse(res);
}

// Habilita la siguiente parte del examen para todos los alumnos de la ventana.
export async function enableNextExamPart(windowId) {
  const res = await fetch(`${API_BASE_URL}/exam-windows/${windowId}/habilitar-parte`, {
    method: "POST",
    headers: getAuthHeaders(),
  });

  return await handleResponse(res);
}

// Alumnos que terminaron una parte y esperan la siguiente (con la nota de esa parte).
export async function getStudentsWaitingNextPart(windowId) {
  const res = await fetch(`${API_BASE_URL}/exam-windows/${windowId}/esperando-parte`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  return await handleResponse(res);
}

// Habilita la siguiente parte a los alumnos elegidos (ids de intento), todos a la vez.
export async function enableNextPartForStudents(windowId, attemptIds) {
  const res = await fetch(`${API_BASE_URL}/exam-windows/${windowId}/habilitar-alumnos`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ attemptIds }),
  });

  return await handleResponse(res);
}

// Fin del examen, alumnos rindiendo con su propio fin e historial de extensiones de tiempo.
export async function getExamWindowTime(windowId) {
  const res = await fetch(`${API_BASE_URL}/exam-windows/${windowId}/tiempo`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  return await handleResponse(res);
}

// Da minutos extra a todos los alumnos de la ventana, o a uno solo si se pasa attemptId.
export async function extendExamWindowTime(windowId, { minutos, motivo, attemptId } = {}) {
  const res = await fetch(`${API_BASE_URL}/exam-windows/${windowId}/extender-tiempo`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ minutos, motivo, attemptId }),
  });

  return await handleResponse(res);
}

export async function regeneratePartCode(windowId) {
  const res = await fetch(`${API_BASE_URL}/exam-windows/${windowId}/regenerar-codigo-parte`, {
    method: "POST",
    headers: getAuthHeaders(),
  });

  return await handleResponse(res);
}

// Exam attempt endpoints
export async function getExamAttemptResults(attemptId) {
  try {
    await ensureSEBSession();
    const res = await fetch(`${API_BASE_URL}/exam-attempts/${attemptId}/results`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Exam attempt endpoints (continued)
export async function checkExamAttempt(examId, windowId) {
  try {
    await ensureSEBSession();
    const res = await fetch(`${API_BASE_URL}/exam-attempts/check/${examId}?windowId=${windowId}`, {
      method: "GET",
      cache: "no-store",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function startExamAttempt({ examId, examWindowId }) {
  try {
    await ensureSEBSession();
    const res = await fetch(`${API_BASE_URL}/exam-attempts/start`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ examId, examWindowId }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Avanza el intento a la siguiente parte (o lo finaliza si era la última).
// `respuestas` solo es relevante para partes de multiple_choice.
export async function advancePart(attemptId, respuestas = {}) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-attempts/${attemptId}/advance-part`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ respuestas }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Confirma el paso a la siguiente parte tras el estado "esperando_continuar".
// `codigo` solo hace falta si el profesor bloqueó el avance y todavía no habilitó la parte.
export async function continuePart(attemptId, codigo) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-attempts/${attemptId}/continue-part`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(codigo ? { codigo } : {}),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Autoguarda las respuestas de la parte en curso (índices originales de opciones).
export async function saveDraftAnswers(attemptId, respuestas) {
  const res = await fetch(`${API_BASE_URL}/exam-attempts/${attemptId}/draft`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify({ respuestas }),
  });

  return await handleResponse(res);
}

// Estado del intento: si el profesor cerró el examen o habilitó la siguiente parte.
export async function getAttemptStatus(attemptId) {
  const res = await fetch(`${API_BASE_URL}/exam-attempts/${attemptId}/status`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  return await handleResponse(res);
}

export async function sendAttemptHeartbeat(attemptId) {
  const res = await fetch(`${API_BASE_URL}/exam-attempts/${attemptId}/heartbeat`, {
    method: "POST",
    headers: getAuthHeaders(),
  });

  return await handleResponse(res);
}

// Exam files endpoints
export async function getExamAttemptFiles(examId) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-files/${examId}/files`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function saveExamAttemptFile(examId, filename, content) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-files/${examId}/files`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ filename, content }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function deleteExamAttemptFile(examId, filename) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-files/${examId}/files/${filename}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function saveSubmissionFiles(examId, files) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-files/${examId}/files/submission`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ files }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Code execution endpoint
export async function runCode({ code, language, examId, partId, input }) {
  try {
    const res = await fetch(`${API_BASE_URL}/code-execution/run`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ code, language, examId, partId, input }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function getExamFiles(examId, version) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-files/${examId}/files?version=${version}`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Moodle Integration endpoints
export async function verifyMoodleConnection({ moodleUrl, moodleToken }) {
  try {
    const res = await fetch(`${API_BASE_URL}/moodle/verify`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ moodleUrl, moodleToken }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function getMoodleCourseInfo(courseId, moodleUrl, moodleToken) {
  try {
    const res = await fetch(`${API_BASE_URL}/moodle/courses/${courseId}`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ moodleUrl, moodleToken }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function getMoodleCourseAssignments(courseId, moodleUrl, moodleToken) {
  try {
    const res = await fetch(`${API_BASE_URL}/moodle/courses/${courseId}/assignments`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ moodleUrl, moodleToken }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function updateWindowMoodleConfig(windowId, config) {
  try {
    const res = await fetch(`${API_BASE_URL}/moodle/exam-windows/${windowId}/config`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify(config),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function syncGradesToMoodle(windowId) {
  try {
    const res = await fetch(`${API_BASE_URL}/moodle/exam-windows/${windowId}/sync-grades`, {
      method: "POST",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function getMoodleSyncStatus(windowId) {
  try {
    const res = await fetch(`${API_BASE_URL}/moodle/exam-windows/${windowId}/sync-status`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Exam testing and reference solution endpoints
export async function testExamSolution(examId, code, useReferenceSolution = false) {
  try {
    const res = await fetch(`${API_BASE_URL}/exams/${examId}/test-solution`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ code, useReferenceSolution }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function testSolutionPreview(code, language, testCases, datasetFiles = []) {
  try {
    const res = await fetch(`${API_BASE_URL}/exams/test-solution-preview`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ code, language, testCases, datasetFiles }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function saveReferenceSolution(examId, solucionReferencia) {
  try {
    const res = await fetch(`${API_BASE_URL}/exams/${examId}/reference-solution`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ solucionReferencia }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Reference solution files endpoints (multi-file support)
export async function getReferenceFiles(examId) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-files/${examId}/reference-solution`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function saveReferenceFiles(examId, files) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-files/${examId}/reference-solution`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ files }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function deleteReferenceFile(examId, filename) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-files/${examId}/reference-solution/${filename}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Manual grading endpoints
export async function getAttemptProfessorView(attemptId) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-attempts/${attemptId}/professor-view`, {
      method: "GET",
      headers: getAuthHeaders(),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function executeCodeForGrading({ code, language, filename, examId, customInput, testCases }) {
  try {
    const payload = {
      code,
      language,
      filename,
      ...(examId !== undefined && { examId }),
      ...(customInput !== undefined && { customInput }),
      ...(testCases !== undefined && { testCases }),
    };

    const res = await fetch(`${API_BASE_URL}/code-execution/execute`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

export async function saveManualGrade(attemptId, calificacionManual) {
  try {
    const res = await fetch(`${API_BASE_URL}/exam-attempts/${attemptId}/manual-grade`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ calificacionManual }),
    });

    return await handleResponse(res);
  } catch (err) {
    throw err;
  }
}

// Genera un .seb de prueba con la configuración del formulario (aunque no esté guardada)
// que abre el examen en vista previa dentro de SEB.
export async function testSEBConfig(settings) {
  const res = await fetch(`${API_BASE_URL}/exam-start/test-download`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(settings),
  });
  return await handleResponse(res);
}

// Examen para la vista previa dentro de SEB, con el token corto de vista previa
// (SEB abre su propio navegador, sin la sesión del profesor).
export async function getSEBPreviewExam(examId, previewToken) {
  const res = await fetch(`${API_BASE_URL}/exam-start/preview/${examId}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${previewToken}` },
  });

  return await handleResponse(res);
}
