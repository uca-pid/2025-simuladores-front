import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, momentLocalizer } from 'react-big-calendar';
import moment from 'moment';
import 'moment/locale/es';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { useAuth } from '../contexts/AuthContext';
import { useModal } from '../hooks';
import { getExams, getExamWindowsProfesor, createExamWindow, updateExamWindow, toggleExamWindowActive, closeExamWindow, enableNextExamPart, regeneratePartCode, testSEBConfig } from '../services/api';
import BackToMainButton from '../components/BackToMainButton';
import Modal from '../components/Modal';
import WaitingStudentsPanel from '../components/WaitingStudentsPanel';
import TimeExtensionPanel from '../components/TimeExtensionPanel';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../button-styles.css';
import './ExamWindows.css';

moment.locale('es');
const localizer = momentLocalizer(moment);
const DEFAULT_SEB_QUIT_URL = process.env.REACT_APP_SEB_QUIT_URL || `${window.location.origin}/`;

const generateSEBPassword = () => {
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  return window.btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

const WINDOW_STATUS_STYLES = {
  programada: { solid: 'var(--primary-color)', a: 'rgba(99, 102, 241, 0.12)', b: 'rgba(139, 92, 246, 0.18)' },
  cerrada_inscripciones: { solid: 'var(--warning-color)', a: 'rgba(245, 158, 11, 0.12)', b: 'rgba(245, 158, 11, 0.20)' },
  en_curso: { solid: 'var(--success-color)', a: 'rgba(16, 185, 129, 0.12)', b: 'rgba(16, 185, 129, 0.20)' },
  finalizada: { solid: '#cbd5e1', a: 'rgba(148, 163, 184, 0.10)', b: 'rgba(148, 163, 184, 0.18)' }
};

function getEffectiveState(window) {
  return (window.sinTiempo && window.estado === 'programada') ? 'en_curso' : window.estado;
}

// Ventana en la que los alumnos pueden estar rindiendo ahora (el profesor puede cerrarla o habilitar partes)
function isWindowLive(window) {
  if (!window || !window.activa || window.estado === 'finalizada') return false;
  return window.sinTiempo || window.estado === 'en_curso';
}

export default function ExamWindowsPage() {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const scopedExamId = searchParams.get('examId');
  const openCreateOnLoad = searchParams.get('openCreate') === '1';
  const { modal, showModal, closeModal } = useModal();
  const [examWindows, setExamWindows] = useState([]);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingWindow, setEditingWindow] = useState(null);
  const [copiedCodeId, setCopiedCodeId] = useState(null);
  const [examFilterIds, setExamFilterIds] = useState(() => scopedExamId ? [scopedExamId] : []);
  const [examSearchInput, setExamSearchInput] = useState('');
  const [examDropdownOpen, setExamDropdownOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState([]);
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [calendarView, setCalendarView] = useState('week');
  const [viewMode, setViewMode] = useState('list');
  const [formData, setFormData] = useState({
    examId: '',
    nombre: '',
    fechaInicio: '',
    duracion: 120,
    modalidad: 'remoto',
    cupoMaximo: 30,
    notas: '',
    usaSEB: false,
    kioskMode: 0,
    sinTiempo: false,
    requierePresente: false,
    modoAvanceParte: 'libre',
    // SEB Configuración
    sebKioskMode: 0,
    sebShowTaskBar: false,
    sebBrowserViewMode: 0,
    sebAllowAddressBar: false,
    sebEnableBrowserWindowToolbar: false,
    sebAllowQuit: true,
    sebAllowReload: true,
    sebAllowBrowsingBackForward: false,
    sebEnableEsc: false,
    sebEnableAltTab: false,
    sebEnableAltEsc: false,
    sebEnableAltF4: false,
    sebEnableStartMenu: false,
    sebEnableRightMouse: true,
    sebEnablePrintScreen: true,
    sebEnableFunctionKeys: true,
    sebEnableCtrlEsc: false,
    sebClipboardPolicy: 2,
    sebCreateNewDesktop: true,
    sebLockOnMessageSocketClose: true,
    sebAllowSwitchToApplications: false,
    sebAllowDeveloperConsole: false,
    sebAllowDownloads: true,
    sebAllowUploads: false,
    sebUnsafeMode: false,
    sebEnableTaskManager: false,
    sebAllowZoom: false,
    sebAllowTeams: false,
    sebBrowserWindowAllowMinimize: false,
    sebQuitUrl: DEFAULT_SEB_QUIT_URL,
    sebQuitPassword: '',
    sebSettingsPassword: ''
  });
  const [validationErrors, setValidationErrors] = useState({});
  // Archivo .seb de prueba generado con la configuración del formulario
  const [pruebaSEB, setPruebaSEB] = useState(null);
  const [generandoPruebaSEB, setGenerandoPruebaSEB] = useState(false);
  const [isSavingWindow, setIsSavingWindow] = useState(false);
  const [, setIsAutoUpdating] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(null);

  const adjustTextareaHeight = (textarea) => {
    if (!textarea) return;
    const maxHeight = 200;
    textarea.style.height = 'auto';
    const newHeight = Math.max(60, Math.min(maxHeight, textarea.scrollHeight));
    textarea.style.height = newHeight + 'px';
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
  };

  const loadData = useCallback(async (isBackgroundUpdate = false) => {
    try {
      if (!isBackgroundUpdate) {
        setLoading(true);
      } else {
        setIsAutoUpdating(true);
      }
      
      if (!token) {
        console.error('No token available');
        navigate('/login');
        return;
      }
      
      const examsData = await getExams();
      setExams(examsData);

      const windowsData = await getExamWindowsProfesor();
      setExamWindows(windowsData);
      setLastUpdate(new Date());
    } catch (error) {
      console.error('Error cargando datos:', error);
      if (!isBackgroundUpdate) {
        showModal('error', 'Error', 'Error cargando los datos');
      }
    } finally {
      if (!isBackgroundUpdate) {
        setLoading(false);
      } else {
        setIsAutoUpdating(false);
      }
    }
  }, [token, navigate, showModal]);

  useEffect(() => {
    if (!user || user.rol !== 'professor') {
      navigate('/');
      return;
    }
    loadData(false);
  }, [user, navigate, loadData]);

  // ?examId=X solo arma el estado inicial (filtro y, con openCreate=1, el modal
  // con el examen preseleccionado). Después se limpia de la URL para que la
  // página se comporte como la normal y no quede atada a ese examen.
  useEffect(() => {
    if (loading || !scopedExamId) return;
    if (openCreateOnLoad) {
      resetForm(scopedExamId);
      setShowCreateModal(true);
    }
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCreateOnLoad, loading, scopedExamId]);

  // Auto-refresh periódico (reemplaza WebSocket eliminado)
  useEffect(() => {
    if (!user || user.rol !== 'professor' || !token) {
      return;
    }

    const interval = setInterval(() => {
      loadData(true);
    }, 30000); // Actualizar cada 30 segundos

    return () => clearInterval(interval);
  }, [user, token, loadData]);

  useEffect(() => {
    if (showCreateModal && editingWindow) {
      setTimeout(() => {
        const textarea = document.querySelector('textarea[name="notas"]');
        adjustTextareaHeight(textarea);
      }, 100);
    }
  }, [showCreateModal, editingWindow]);

  // Bloquea el scroll de la página de fondo mientras el modal está abierto,
  // para que la rueda del mouse solo scrollee el contenido del modal
  useEffect(() => {
    if (showCreateModal) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    }
  }, [showCreateModal]);

  // Con preguntas de archivo adjunto SEB siempre deja subir archivos (el back lo fuerza)
  const examenPideArchivos = (exams.find(e => String(e.id) === String(formData.examId))?.partes || [])
    .some(parte => (parte.preguntas || []).some(pregunta => pregunta.tipo === 'file_upload'));

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    const inputValue = type === 'checkbox' ? checked : value;
    setFormData(prev => {
      const next = { ...prev, [name]: inputValue };
      if (name === 'usaSEB' && checked) {
        if (!next.sebQuitPassword) next.sebQuitPassword = generateSEBPassword();
        if (!next.sebSettingsPassword) next.sebSettingsPassword = generateSEBPassword();
      }
      return next;
    });
    
    if (validationErrors[name]) {
      setValidationErrors(prev => ({ ...prev, [name]: false }));
    }
  };

  const resetForm = (presetExamId = '') => {
    setPruebaSEB(null);
    setFormData({
      examId: presetExamId,
      nombre: '',
      fechaInicio: '',
      duracion: 120,
      modalidad: 'remoto',
      cupoMaximo: 30,
      notas: '',
      usaSEB: false,
      kioskMode: 0,
      sinTiempo: false,
      requierePresente: false,
      modoAvanceParte: 'libre',
      // SEB Configuración
      sebKioskMode: 0,
      sebShowTaskBar: false,
      sebBrowserViewMode: 0,
      sebAllowAddressBar: false,
      sebEnableBrowserWindowToolbar: false,
      sebAllowQuit: true,
      sebAllowReload: true,
      sebAllowBrowsingBackForward: false,
      sebEnableEsc: false,
      sebEnableAltTab: false,
      sebEnableAltEsc: false,
      sebEnableAltF4: false,
      sebEnableStartMenu: false,
      sebEnableRightMouse: true,
      sebEnablePrintScreen: true,
      sebEnableFunctionKeys: true,
      sebEnableCtrlEsc: false,
      sebClipboardPolicy: 2,
      sebCreateNewDesktop: true,
      sebLockOnMessageSocketClose: true,
      sebAllowSwitchToApplications: false,
      sebAllowDeveloperConsole: false,
      sebAllowDownloads: true,
      sebAllowUploads: false,
      sebUnsafeMode: false,
      sebEnableTaskManager: false,
      sebAllowZoom: false,
      sebAllowTeams: false,
      sebBrowserWindowAllowMinimize: false,
      sebQuitUrl: DEFAULT_SEB_QUIT_URL,
      sebQuitPassword: '',
      sebSettingsPassword: ''
    });
    setEditingWindow(null);
    setValidationErrors({});
    setIsSavingWindow(false);
  };

  const handleCreateWindow = () => {
    resetForm();
    setShowCreateModal(true);
  };

  const handleSelectSlot = (slotInfo) => {
    if (exams.length === 0) return;
    resetForm();
    setFormData(prev => ({ ...prev, fechaInicio: formatDateTimeLocal(slotInfo.start) }));
    setShowCreateModal(true);
  };

  const handleSelectEvent = (event) => {
    handleEditWindow(event.resource);
  };

  const addExamFilter = (examId) => {
    setExamFilterIds(prev => prev.includes(String(examId)) ? prev : [...prev, String(examId)]);
  };

  const removeExamFilter = (examId) => {
    setExamFilterIds(prev => prev.filter(id => id !== String(examId)));
  };

  const filteredWindows = useMemo(() => {
    return examWindows
      .filter(w => examFilterIds.length === 0 || examFilterIds.includes(String(w.examId)))
      .filter(w => statusFilter.length === 0 || statusFilter.includes(getEffectiveState(w)));
  }, [examWindows, examFilterIds, statusFilter]);

  const toggleStatusFilter = (estado) => {
    setStatusFilter(prev => prev.includes(estado) ? prev.filter(s => s !== estado) : [...prev, estado]);
  };

  const STATUS_OPTIONS = [
    { key: 'programada', label: '📅 Programada', badgeClass: 'bg-primary' },
    { key: 'cerrada_inscripciones', label: '🔒 Cerrada', badgeClass: 'bg-warning text-dark' },
    { key: 'en_curso', label: '▶️ En Curso', badgeClass: 'bg-success' },
    { key: 'finalizada', label: '✅ Finalizada', badgeClass: 'bg-secondary' }
  ];

  const calendarEvents = useMemo(() => {
    return filteredWindows
      .filter(w => !w.sinTiempo && w.fechaInicio)
      .map(w => {
        const start = new Date(w.fechaInicio);
        const end = new Date(start.getTime() + ((w.duracion || 0) * 60 * 1000));
        return { id: w.id, title: `${w.nombre} · ${w.exam?.titulo || ''}`, start, end, resource: w };
      });
  }, [filteredWindows]);

  const sinTiempoWindows = useMemo(
    () => filteredWindows.filter(w => w.sinTiempo),
    [filteredWindows]
  );

  const listViewWindows = useMemo(() => {
    return [...filteredWindows].sort((a, b) => {
      if (!a.fechaInicio && !b.fechaInicio) return 0;
      if (!a.fechaInicio) return 1;
      if (!b.fechaInicio) return -1;
      return new Date(a.fechaInicio) - new Date(b.fechaInicio);
    });
  }, [filteredWindows]);

  const pendingCorrectionWindows = useMemo(
    () => examWindows.filter(w => (w.pendientesCorreccionCount || 0) > 0),
    [examWindows]
  );

  const eventPropGetter = (event) => {
    const st = WINDOW_STATUS_STYLES[getEffectiveState(event.resource)] || WINDOW_STATUS_STYLES.programada;
    return {
      style: {
        backgroundColor: st.solid,
        borderColor: st.solid,
        borderRadius: '6px',
        color: '#fff'
      }
    };
  };

  const dayPreviewEvents = useMemo(() => {
    if (!formData.fechaInicio) return [];
    const selectedDay = new Date(formData.fechaInicio);
    const sameDay = (d) =>
      d.getFullYear() === selectedDay.getFullYear() &&
      d.getMonth() === selectedDay.getMonth() &&
      d.getDate() === selectedDay.getDate();

    const others = examWindows
      .filter(w => !w.sinTiempo && w.fechaInicio && (!editingWindow || w.id !== editingWindow.id))
      .filter(w => sameDay(new Date(w.fechaInicio)))
      .map(w => {
        const start = new Date(w.fechaInicio);
        const end = new Date(start.getTime() + ((w.duracion || 0) * 60 * 1000));
        return { id: w.id, title: `${w.nombre} · ${w.exam?.titulo || ''}`, start, end, isDraft: false };
      });

    const draftStart = selectedDay;
    const draftEnd = new Date(draftStart.getTime() + ((parseInt(formData.duracion, 10) || 0) * 60 * 1000));
    const draft = {
      id: 'draft',
      title: formData.nombre ? `${formData.nombre} (nueva)` : 'Nueva ventana',
      start: draftStart,
      end: draftEnd,
      isDraft: true
    };

    return [...others, draft];
  }, [formData.fechaInicio, formData.duracion, formData.nombre, examWindows, editingWindow]);

  const dayPreviewEventPropGetter = (event) => ({
    style: {
      backgroundColor: event.isDraft ? 'var(--primary-color)' : '#94a3b8',
      borderColor: event.isDraft ? 'var(--primary-color)' : '#94a3b8',
      borderRadius: '6px',
      color: '#fff',
      opacity: event.isDraft ? 1 : 0.75
    }
  });

  const formatDateTimeLocal = (dateString) => {
    const date = new Date(dateString);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  const calculateEndTime = (startTime, duration) => {
    const start = new Date(startTime);
    const end = new Date(start.getTime() + (duration * 60 * 1000));
    return end.toLocaleTimeString();
  };

  const validateEndTimeNotPast = (startTime, duration) => {
    const start = new Date(startTime);
    const end = new Date(start.getTime() + (duration * 60 * 1000));
    const now = new Date();
    return end > now;
  };

  const handleEditWindow = (window) => {
    setPruebaSEB(null);
    const isInfinite = window.sinTiempo || false;
    setFormData({
      examId: window.examId,
      nombre: window.nombre || '',
      fechaInicio: window.fechaInicio ? formatDateTimeLocal(window.fechaInicio) : '',
      duracion: window.duracion || 120,
      modalidad: window.modalidad,
      cupoMaximo: window.cupoMaximo,
      notas: window.notas || '',
      usaSEB: window.usaSEB || false,
      kioskMode: window.kioskMode || 0,
      sinTiempo: isInfinite,
      requierePresente: isInfinite ? false : (window.requierePresente || false),
      modoAvanceParte: window.modoAvanceParte ?? 'libre',
      // SEB Configuración
      sebKioskMode: window.sebKioskMode ?? 0,
      sebShowTaskBar: window.sebShowTaskBar ?? false,
      sebBrowserViewMode: window.sebBrowserViewMode ?? 0,
      sebAllowAddressBar: window.sebAllowAddressBar ?? false,
      sebEnableBrowserWindowToolbar: window.sebEnableBrowserWindowToolbar ?? false,
      sebAllowQuit: window.sebAllowQuit ?? true,
      sebAllowReload: window.sebAllowReload ?? true,
      sebAllowBrowsingBackForward: window.sebAllowBrowsingBackForward ?? false,
      sebEnableEsc: window.sebEnableEsc ?? false,
      sebEnableAltTab: window.sebEnableAltTab ?? false,
      sebEnableAltEsc: window.sebEnableAltEsc ?? false,
      sebEnableAltF4: window.sebEnableAltF4 ?? false,
      sebEnableStartMenu: window.sebEnableStartMenu ?? false,
      sebEnableRightMouse: window.sebEnableRightMouse ?? true,
      sebEnablePrintScreen: window.sebEnablePrintScreen ?? true,
      sebEnableFunctionKeys: window.sebEnableFunctionKeys ?? true,
      sebEnableCtrlEsc: window.sebEnableCtrlEsc ?? false,
      sebClipboardPolicy: window.sebClipboardPolicy ?? 2,
      sebCreateNewDesktop: window.sebCreateNewDesktop ?? true,
      sebLockOnMessageSocketClose: window.sebLockOnMessageSocketClose ?? true,
      sebAllowSwitchToApplications: window.sebAllowSwitchToApplications ?? false,
      sebAllowDeveloperConsole: window.sebAllowDeveloperConsole ?? false,
      sebAllowDownloads: window.sebAllowDownloads ?? true,
      sebAllowUploads: window.sebAllowUploads ?? false,
      sebUnsafeMode: window.sebUnsafeMode ?? false,
      sebEnableTaskManager: window.sebEnableTaskManager ?? false,
      sebAllowZoom: window.sebAllowZoom ?? false,
      sebAllowTeams: window.sebAllowTeams ?? false,
      sebBrowserWindowAllowMinimize: window.sebBrowserWindowAllowMinimize ?? false,
      sebQuitUrl: window.sebQuitUrl || DEFAULT_SEB_QUIT_URL,
      sebQuitPassword: window.sebQuitPassword || (window.usaSEB ? generateSEBPassword() : ''),
      sebSettingsPassword: window.sebSettingsPassword || (window.usaSEB ? generateSEBPassword() : '')
    });
    setEditingWindow(window);
    setShowCreateModal(true);
  };

  const validateForm = () => {
    const errors = [];
    const fieldErrors = {};
    
    if (!formData.nombre || formData.nombre.trim() === '') {
      errors.push('Debe ingresar un nombre para la ventana');
      fieldErrors.nombre = true;
    }
    
    if (!formData.examId) {
      errors.push('Debe seleccionar un examen');
      fieldErrors.examId = true;
    }
    
    if (!formData.sinTiempo) {
      if (!formData.fechaInicio) {
        errors.push('Debe seleccionar una fecha y hora de inicio');
        fieldErrors.fechaInicio = true;
      }
      
      if (!formData.duracion || formData.duracion <= 0) {
        errors.push('La duración debe ser mayor a 0 minutos');
        fieldErrors.duracion = true;
      } else if (formData.duracion > 9999) {
        errors.push('La duración no puede ser mayor a 9999 minutos');
        fieldErrors.duracion = true;
      }
    }
    
    if (!formData.modalidad) {
      errors.push('Debe seleccionar una modalidad');
      fieldErrors.modalidad = true;
    }
    
    if (!formData.cupoMaximo || formData.cupoMaximo <= 0) {
      errors.push('El cupo máximo debe ser mayor a 0');
      fieldErrors.cupoMaximo = true;
    } else if (formData.cupoMaximo > 9999) {
      errors.push('El cupo máximo no puede ser mayor a 9999');
      fieldErrors.cupoMaximo = true;
    }
    
    if (editingWindow) {
      const currentActive = typeof editingWindow?.inscritosCount === 'number'
        ? editingWindow.inscritosCount
        : (Array.isArray(editingWindow?.inscripciones)
            ? editingWindow.inscripciones.filter(i => i && (i.cancelledAt == null && i.canceledAt == null)).length
            : 0);
      const desiredCupo = typeof formData.cupoMaximo === 'number' ? formData.cupoMaximo : parseInt(formData.cupoMaximo, 10);
      if (!Number.isNaN(desiredCupo) && desiredCupo < currentActive) {
        errors.push(`El cupo máximo no puede ser menor que los inscriptos actuales (${currentActive}).`);
        fieldErrors.cupoMaximo = true;
      }
    }
    
    if (!formData.sinTiempo && formData.fechaInicio) {
      const fechaInicio = new Date(formData.fechaInicio);
      const ahora = new Date();
      const isEditingEnCurso = !!editingWindow && editingWindow.estado === 'en_curso';
      if (!isEditingEnCurso && fechaInicio <= ahora) {
        errors.push('La fecha y hora de inicio debe ser en el futuro');
        fieldErrors.fechaInicio = true;
      }
      
      if (isEditingEnCurso && formData.duracion > 0) {
        if (!validateEndTimeNotPast(editingWindow.fechaInicio, formData.duracion)) {
          errors.push('La nueva duración resultaría en una hora de finalización que ya pasó');
          fieldErrors.duracion = true;
        }
      }
    }
    
    setValidationErrors(fieldErrors);
    return errors;
  };

  const handleSaveWindow = async (e) => {
    e.preventDefault();
    
    if (isSavingWindow) return;
    
    const validationErrors = validateForm();
    if (validationErrors.length > 0) {
      showModal('error', 'Datos inválidos', validationErrors.join('\n'));
      return;
    }
    
    setIsSavingWindow(true);
    try {
      const isEditingEnCurso = !!editingWindow && editingWindow.estado === 'en_curso';
      const payload = { ...formData };
      
      if (isEditingEnCurso) {
        payload.modalidad = editingWindow.modalidad;
        payload.cupoMaximo = editingWindow.cupoMaximo;
        payload.fechaInicio = editingWindow.fechaInicio;
      }

      if (editingWindow && !isEditingEnCurso) {
        const currentActive = typeof editingWindow?.inscritosCount === 'number'
          ? editingWindow.inscritosCount
          : (Array.isArray(editingWindow?.inscripciones)
              ? editingWindow.inscripciones.filter(i => i && (i.cancelledAt == null && i.canceledAt == null)).length
              : 0);
        const desiredCupo = typeof payload.cupoMaximo === 'number' ? payload.cupoMaximo : parseInt(payload.cupoMaximo, 10);
        const startsAt = new Date(formData.fechaInicio);
        const now = new Date();
        if (!Number.isNaN(desiredCupo) && desiredCupo === currentActive) {
          payload.estado = 'cerrada_inscripciones';
        } else if (
          !Number.isNaN(desiredCupo) &&
          desiredCupo > currentActive &&
          editingWindow.estado === 'cerrada_inscripciones' &&
          (editingWindow.sinTiempo || now < startsAt)
        ) {
          payload.estado = 'programada';
        }

      }

      if (editingWindow) {
        await updateExamWindow(editingWindow.id, payload);
      } else {
        await createExamWindow(payload);
      }

      showModal('success', '¡Éxito!',
        `Ventana ${editingWindow ? 'actualizada' : 'creada'} correctamente`);
      setShowCreateModal(false);
      resetForm();
      loadData();
    } catch (error) {
      console.error('Error guardando ventana:', error);
      showModal('error', 'Error', error.message || 'Error de conexión');
    } finally {
      setIsSavingWindow(false);
    }
  };

  const handleToggleActive = async (windowId, currentActive) => {
    const action = currentActive ? 'desactivar' : 'activar';
    
    // Actualización optimista: actualiza UI inmediatamente
    setExamWindows(prev => prev.map(window => 
      window.id === windowId 
        ? { ...window, activa: !currentActive }
        : window
    ));
    
    try {
      const result = await toggleExamWindowActive(windowId);
      // Confirma el cambio con los datos del servidor
      setExamWindows(prev => prev.map(window =>
        window.id === windowId
          ? { ...window, activa: result.window.activa }
          : window
      ));
    } catch (error) {
      // Revierte el cambio optimista si hay error
      setExamWindows(prev => prev.map(window => 
        window.id === windowId 
          ? { ...window, activa: currentActive }
          : window
      ));
      console.error(`Error ${action}ndo ventana:`, error);
      showModal('error', 'Error', 'Error de conexión');
    }
  };

  // Aplica a la lista y a la ventana abierta en el modal los cambios devueltos por el servidor
  const patchWindow = (windowId, changes) => {
    setExamWindows(prev => prev.map(x => (x.id === windowId ? { ...x, ...changes } : x)));
    setEditingWindow(prev => (prev && prev.id === windowId ? { ...prev, ...changes } : prev));
  };

  const handleTestSEBConfig = async () => {
    setGenerandoPruebaSEB(true);
    try {
      const result = await testSEBConfig({ ...formData, examId: Number(formData.examId) });
      setPruebaSEB(result);
      if (result.sebUrl) {
        const link = document.createElement("a");
        link.href = result.sebUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (error) {
      showModal('error', 'Error', error.message || 'No se pudo generar la prueba de SEB');
    } finally {
      setGenerandoPruebaSEB(false);
    }
  };

  const handleCloseWindow = (w) => {
    showModal(
      'warning',
      'Cerrar examen',
      `¿Cerrar "${w.nombre}" para todos? Los alumnos que estén rindiendo no van a poder seguir y se les corregirá lo que tengan guardado. Esta acción no se puede deshacer.`,
      async () => {
        closeModal();
        try {
          const result = await closeExamWindow(w.id);
          patchWindow(w.id, { estado: 'finalizada' });
          showModal('success', 'Examen cerrado', result.message);
          loadData(true);
        } catch (error) {
          showModal('error', 'Error', error.message || 'No se pudo cerrar el examen');
        }
      },
      true,
      'Cerrar examen'
    );
  };

  // Habilitar una parte afecta a todos los alumnos y no se puede deshacer: se
  // pide confirmación, y el botón queda deshabilitado mientras corre el pedido
  // para que un doble clic no habilite dos partes.
  const [habilitandoParte, setHabilitandoParte] = useState(false);
  const handleEnableNextPart = (w) => {
    if (habilitandoParte) return;
    const siguiente = (w.partesHabilitadas ?? 1) + 1;
    showModal(
      'warning',
      `Habilitar parte ${siguiente}`,
      `¿Habilitar la parte ${siguiente} para todos los alumnos de "${w.nombre}"? Esta acción no se puede deshacer.`,
      async () => {
        closeModal();
        setHabilitandoParte(true);
        try {
          const result = await enableNextExamPart(w.id);
          patchWindow(w.id, { partesHabilitadas: result.partesHabilitadas });
        } catch (error) {
          showModal('error', 'Error', error.message || 'No se pudo habilitar la parte');
        } finally {
          setHabilitandoParte(false);
        }
      },
      true,
      `Habilitar parte ${siguiente}`
    );
  };

  const handleRegeneratePartCode = async (w) => {
    try {
      const result = await regeneratePartCode(w.id);
      patchWindow(w.id, { codigoParte: result.codigoParte });
    } catch (error) {
      showModal('error', 'Error', error.message || 'No se pudo generar un nuevo código');
    }
  };

  const getStatusBadge = (estado) => {
    const badges = {
      programada: 'bg-primary',
      cerrada_inscripciones: 'bg-warning text-dark',
      en_curso: 'bg-success',
      finalizada: 'bg-secondary'
    };
    
    const labels = {
      programada: '📅 Programada',
      cerrada_inscripciones: '🔒 Cerrada a Inscripciones',
      en_curso: '▶️ En Curso',
      finalizada: '✅ Finalizada'
    };

    return (
      <span className={`badge ${badges[estado] || 'bg-secondary'}`}>
        {labels[estado] || estado}
      </span>
    );
  };

  const getInscritosCount = (w) => {
    if (typeof w?.inscritosCount === 'number') return w.inscritosCount;
    if (Array.isArray(w?.inscripciones)) {
      return w.inscripciones.filter((i) => i && (i.cancelledAt == null && i.canceledAt == null)).length;
    }
    return 0;
  };

  const handleCopyCode = async (windowId, codigo) => {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiedCodeId(windowId);
      setTimeout(() => setCopiedCodeId((current) => (current === windowId ? null : current)), 1500);
    } catch (error) {
      console.error('No se pudo copiar el código:', error);
    }
  };

  if (loading) {
    return (
      <div className="container-fluid container-lg py-5 px-3 px-md-4">
        <div className="loading-container">
          <div className="modern-spinner"></div>
          <p>Cargando ventanas de examen...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container-fluid container-lg py-5 px-3 px-md-4">
      <div className="modern-card mb-4">
        <div className="modern-card-header">
          <div className="exam-windows-header">
            <div className="header-content-section">
              <h1 className="page-title mb-1">
                <i className="fas fa-calendar-alt me-2" style={{ color: 'var(--primary-color)' }}></i>
                <span className="title-text">Ventanas de Examen</span>
              </h1>
              <p className="page-subtitle mb-0">
                Gestiona los horarios y modalidades de tus exámenes
                {lastUpdate && (
                  <span className="ms-2 text-muted update-time">
                    • Última actualización: {lastUpdate.toLocaleTimeString()}
                  </span>
                )}
              </p>
            </div>
            <div className="header-actions-section">
              <div className="d-flex gap-2 flex-wrap justify-content-end">
                <button
                  className="modern-btn modern-btn-primary modern-btn-sm"
                  onClick={handleCreateWindow}
                  disabled={exams.length === 0}
                  style={
                    exams.length === 0
                      ? {
                          background: '#d1d5db',
                          borderColor: '#d1d5db',
                          color: '#6b7280',
                          cursor: 'not-allowed',
                          boxShadow: 'none',
                        }
                      : {}
                  }
                >
                  <i className="fas fa-plus me-2"></i>
                  <span className="btn-text">Nueva Ventana</span>
                </button>
                <BackToMainButton className="modern-btn modern-btn-secondary modern-btn-sm" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {exams.length === 0 && (
        <div className="error-message mb-4">
          <i className="fas fa-info-circle"></i>
          Necesitas crear al menos un examen antes de poder programar ventanas.
        </div>
      )}

      {pendingCorrectionWindows.length > 0 && (
        <div className="modern-card mb-4" style={{ borderLeft: '4px solid var(--warning-color)' }}>
          <div className="modern-card-body d-flex flex-wrap align-items-center gap-3">
            <div style={{ fontSize: '1.5rem', color: 'var(--warning-color)' }}>
              <i className="fas fa-exclamation-circle"></i>
            </div>
            <div className="flex-grow-1">
              <strong>Pendientes de corrección ({pendingCorrectionWindows.length})</strong>
              <div className="d-flex flex-wrap gap-2 mt-2">
                {pendingCorrectionWindows.map(w => (
                  <button
                    key={w.id}
                    type="button"
                    className="modern-btn modern-btn-secondary modern-btn-sm"
                    onClick={() => navigate(
                      w.primerIntentoPendienteId
                        ? `/exam-windows/${w.id}/results/${w.primerIntentoPendienteId}`
                        : `/exam-windows/${w.id}/results`
                    )}
                  >
                    {w.nombre}
                    <span className="badge bg-warning text-dark ms-2">{w.pendientesCorreccionCount}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="modern-card mb-4 filter-bar-card">
        <div className="modern-card-body">
          <div className="row g-3 align-items-start">
            <div className="col-md-5">
              <h6 className="panel-title mb-2">
                <i className="fas fa-filter me-2" style={{ color: 'var(--primary-color)' }}></i>
                Exámenes
              </h6>
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="form-control modern-input filter-dropdown-toggle d-flex justify-content-between align-items-center"
                  style={{ borderRadius: '8px', padding: '0.5rem 0.75rem', fontSize: '0.85rem', cursor: 'pointer', background: 'white' }}
                  onClick={() => setExamDropdownOpen(prev => !prev)}
                >
                  <span className="text-truncate">
                    {examFilterIds.length === 0
                      ? 'Todos los exámenes'
                      : examFilterIds.length === 1
                        ? (exams.find(e => String(e.id) === String(examFilterIds[0]))?.titulo || '1 examen')
                        : `${examFilterIds.length} exámenes seleccionados`}
                  </span>
                  <i className={`fas fa-chevron-${examDropdownOpen ? 'up' : 'down'} ms-2`}></i>
                </button>
                {examDropdownOpen && (
                  <>
                  <div
                    onClick={() => setExamDropdownOpen(false)}
                    style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9 }}
                  />
                  <div
                    className="modern-card"
                    style={{
                      position: 'absolute', top: 'calc(100% + 0.25rem)', left: 0, right: 0, zIndex: 10,
                      border: '1px solid var(--border-color)',
                      transition: 'none',
                      transform: 'none'
                    }}
                  >
                    <div className="p-2" style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <input
                        type="text"
                        autoFocus
                        className="form-control form-control-sm"
                        placeholder="Buscar examen..."
                        value={examSearchInput}
                        onChange={(e) => setExamSearchInput(e.target.value)}
                      />
                    </div>
                    <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
                      {examFilterIds.length > 0 && (
                        <button
                          type="button"
                          className="w-100 text-start"
                          style={{ background: 'none', border: 'none', padding: '0.5rem 0.75rem', fontSize: '0.85rem', cursor: 'pointer', color: 'var(--primary-color)', fontWeight: '600' }}
                          onClick={() => setExamFilterIds([])}
                        >
                          <i className="fas fa-times me-2"></i>
                          Ver todos
                        </button>
                      )}
                      {exams
                        .filter(e => e.titulo.toLowerCase().includes(examSearchInput.trim().toLowerCase()))
                        .map(exam => {
                          const checked = examFilterIds.includes(String(exam.id));
                          return (
                            <button
                              key={exam.id}
                              type="button"
                              className="w-100 text-start d-flex align-items-center gap-2 filter-dropdown-option"
                              style={{ background: 'none', border: 'none', padding: '0.5rem 0.75rem', fontSize: '0.85rem', cursor: 'pointer' }}
                              onClick={() => checked ? removeExamFilter(exam.id) : addExamFilter(exam.id)}
                            >
                              <input type="checkbox" readOnly checked={checked} />
                              <span>{exam.titulo}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                  </>
                )}
              </div>
            </div>

            <div className="col-md-4">
              <h6 className="panel-title mb-2">
                <i className="fas fa-info-circle me-2" style={{ color: 'var(--primary-color)' }}></i>
                Estados
              </h6>
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="form-control modern-input filter-dropdown-toggle d-flex justify-content-between align-items-center"
                  style={{ borderRadius: '8px', padding: '0.5rem 0.75rem', fontSize: '0.85rem', cursor: 'pointer', background: 'white' }}
                  onClick={() => setStatusDropdownOpen(prev => !prev)}
                >
                  <span className="text-truncate">
                    {statusFilter.length === 0
                      ? 'Todos los estados'
                      : `${statusFilter.length} estado(s) seleccionados`}
                  </span>
                  <i className={`fas fa-chevron-${statusDropdownOpen ? 'up' : 'down'} ms-2`}></i>
                </button>
                {statusDropdownOpen && (
                  <>
                  <div
                    onClick={() => setStatusDropdownOpen(false)}
                    style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9 }}
                  />
                  <div
                    className="modern-card"
                    style={{
                      position: 'absolute', top: 'calc(100% + 0.25rem)', left: 0, right: 0, zIndex: 10,
                      border: '1px solid var(--border-color)',
                      transition: 'none',
                      transform: 'none'
                    }}
                  >
                    {statusFilter.length > 0 && (
                      <button
                        type="button"
                        className="w-100 text-start"
                        style={{ background: 'none', border: 'none', padding: '0.5rem 0.75rem', fontSize: '0.85rem', cursor: 'pointer', color: 'var(--primary-color)', fontWeight: '600' }}
                        onClick={() => setStatusFilter([])}
                      >
                        <i className="fas fa-times me-2"></i>
                        Ver todos
                      </button>
                    )}
                    {STATUS_OPTIONS.map(opt => {
                      const checked = statusFilter.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          className="w-100 text-start d-flex align-items-center gap-2 filter-dropdown-option"
                          style={{ background: 'none', border: 'none', padding: '0.5rem 0.75rem', cursor: 'pointer' }}
                          onClick={() => toggleStatusFilter(opt.key)}
                        >
                          <input type="checkbox" readOnly checked={checked} />
                          <span className={`badge ${opt.badgeClass}`}>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  </>
                )}
              </div>
            </div>

            <div className="col-md-3 d-flex align-items-end justify-content-md-end">
              <div className="btn-group" role="group">
                <button
                  type="button"
                  className={`modern-btn modern-btn-sm ${viewMode === 'list' ? 'modern-btn-primary' : 'modern-btn-secondary'}`}
                  onClick={() => setViewMode('list')}
                >
                  <i className="fas fa-list me-2"></i>
                  Lista
                </button>
                <button
                  type="button"
                  className={`modern-btn modern-btn-sm ${viewMode === 'calendar' ? 'modern-btn-primary' : 'modern-btn-secondary'}`}
                  onClick={() => setViewMode('calendar')}
                >
                  <i className="fas fa-calendar-alt me-2"></i>
                  Calendario
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {viewMode === 'calendar' && (
          <div className="col-lg-3">
            <div className="modern-card h-100">
              <div className="modern-card-header">
                <h3 className="modern-card-title">
                  <i className="fas fa-infinity me-2" style={{ color: 'var(--primary-color)' }}></i>
                  Sin horario fijo ({sinTiempoWindows.length})
                </h3>
              </div>
              <div className="modern-card-body">
                {sinTiempoWindows.length === 0 ? (
                  <small className="text-muted">No hay ventanas sin horario fijo.</small>
                ) : (
                  <div className="d-flex flex-column gap-2" style={{ maxHeight: '580px', overflowY: 'auto' }}>
                    {sinTiempoWindows.map(w => (
                      <button
                        key={w.id}
                        type="button"
                        className="w-100 text-start"
                        style={{
                          background: 'none',
                          border: `1px solid ${WINDOW_STATUS_STYLES[getEffectiveState(w)].solid}`,
                          borderRadius: '8px',
                          padding: '0.5rem 0.65rem',
                          cursor: 'pointer'
                        }}
                        onClick={() => handleEditWindow(w)}
                      >
                        <div style={{ fontWeight: '600', fontSize: '0.85rem' }}>{w.nombre}</div>
                        <div style={{ fontSize: '0.75rem', color: '#6c757d' }}>{w.exam?.titulo}</div>
                        <div style={{ fontSize: '0.75rem', fontFamily: 'monospace', fontWeight: 'bold', letterSpacing: '1px', color: 'var(--primary-color)' }}>{w.codigo}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className={viewMode === 'calendar' ? 'col-lg-9' : 'col-12'}>
          {viewMode === 'calendar' ? (
            <div className="modern-card">
              <div className="modern-card-body" style={{ height: '650px' }}>
                <Calendar
                  localizer={localizer}
                  culture="es"
                  events={calendarEvents}
                  startAccessor="start"
                  endAccessor="end"
                  date={calendarDate}
                  onNavigate={setCalendarDate}
                  view={calendarView}
                  onView={setCalendarView}
                  views={['month', 'week', 'day']}
                  selectable
                  onSelectSlot={handleSelectSlot}
                  onSelectEvent={handleSelectEvent}
                  eventPropGetter={eventPropGetter}
                  style={{ height: '100%' }}
                  messages={{
                    next: 'Sig.',
                    previous: 'Ant.',
                    today: 'Hoy',
                    month: 'Mes',
                    week: 'Semana',
                    day: 'Día',
                    noEventsInRange: 'No hay ventanas en este rango de fechas.'
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="modern-card">
              <div className="modern-card-body p-0" style={{ maxHeight: '650px', overflowY: 'auto' }}>
                {listViewWindows.length === 0 ? (
                  <div className="p-4 text-center text-muted">No hay ventanas para mostrar con estos filtros.</div>
                ) : (
                  <table className="table table-hover mb-0">
                    <thead>
                      <tr>
                        <th>Nombre</th>
                        <th>Examen</th>
                        <th>Código</th>
                        <th>Fecha y hora</th>
                        <th>Estado</th>
                        <th>Inscriptos</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {listViewWindows.map(w => {
                        const statusOpt = STATUS_OPTIONS.find(opt => opt.key === getEffectiveState(w));
                        return (
                          <tr key={w.id} style={{ cursor: 'pointer' }} onClick={() => handleEditWindow(w)}>
                            <td>{w.nombre}</td>
                            <td>{w.exam?.titulo}</td>
                            <td onClick={(e) => e.stopPropagation()}>
                              <span style={{ fontFamily: 'monospace', fontWeight: 'bold', letterSpacing: '1px', color: 'var(--primary-color)' }}>
                                {w.codigo}
                              </span>
                              <button
                                type="button"
                                className="copy-code-btn ms-2"
                                onClick={() => handleCopyCode(w.id, w.codigo)}
                                title="Copiar código"
                              >
                                <i className={`fas ${copiedCodeId === w.id ? 'fa-check text-success' : 'fa-copy'}`}></i>
                              </button>
                            </td>
                            <td>
                              {w.sinTiempo
                                ? <span className="text-muted fst-italic">Sin horario fijo</span>
                                : w.fechaInicio
                                  ? `${new Date(w.fechaInicio).toLocaleDateString()} ${new Date(w.fechaInicio).toLocaleTimeString()}`
                                  : '—'}
                            </td>
                            <td>
                              {statusOpt && <span className={`badge ${statusOpt.badgeClass}`}>{statusOpt.label}</span>}
                            </td>
                            <td>{getInscritosCount(w)}/{w.cupoMaximo}</td>
                            <td className="text-end" style={{ whiteSpace: 'nowrap' }}>
                              {isWindowLive(w) && (
                                <button
                                  type="button"
                                  className="modern-btn modern-btn-sm me-2"
                                  style={{ backgroundColor: 'var(--danger-color, #dc3545)', borderColor: 'var(--danger-color, #dc3545)', color: '#fff' }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCloseWindow(w);
                                  }}
                                  title="Cerrar el examen para todos los alumnos"
                                >
                                  <i className="fas fa-stop-circle me-1"></i>
                                  Cerrar
                                </button>
                              )}
                              {w.pendientesCorreccionCount > 0 && (
                                <button
                                  type="button"
                                  className="modern-btn modern-btn-sm"
                                  style={{ backgroundColor: 'var(--primary-color)', borderColor: 'var(--primary-color)', color: '#fff' }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(
                                      w.primerIntentoPendienteId
                                        ? `/exam-windows/${w.id}/results/${w.primerIntentoPendienteId}`
                                        : `/exam-windows/${w.id}/results`
                                    );
                                  }}
                                >
                                  Corregir ({w.pendientesCorreccionCount})
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {showCreateModal && (
        <div 
          className="modal-backdrop-fade"
        >
          <div className="modal show" style={{ display: 'block' }}>
            <div
              className="modal-dialog"
              onClick={(e) => e.stopPropagation()}
              style={{ margin: '1rem auto', maxWidth: '900px', width: '90vw', maxHeight: 'calc(100vh - 2rem)' }}
            >
              <div
                className="modern-card"
                style={{ border: 'none', borderRadius: '16px', maxHeight: 'calc(100vh - 2rem)', display: 'flex', flexDirection: 'column' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modern-card-header" style={{
                  background: 'linear-gradient(135deg, var(--primary-color), var(--secondary-color))',
                  borderRadius: '16px 16px 0 0',
                  color: 'white',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexShrink: 0
                }}>
                  <div>
                    <h5 className="modern-card-title" style={{ color: 'white', margin: 0 }}>
                      <i className="fas fa-calendar-plus me-2"></i>
                      {editingWindow ? 'Editar Ventana' : 'Nueva Ventana de Examen'}
                    </h5>
                    {editingWindow && (
                      <div className="d-flex align-items-center gap-2 mt-1" style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.85)' }}>
                        <span>
                          Código: <span style={{ fontFamily: 'monospace', fontWeight: 'bold', letterSpacing: '1px' }}>{editingWindow.codigo}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(editingWindow.id, editingWindow.codigo)}
                          title="Copiar código"
                          style={{ background: 'none', border: 'none', color: 'inherit', padding: 0, cursor: 'pointer' }}
                        >
                          <i className={`fas ${copiedCodeId === editingWindow.id ? 'fa-check' : 'fa-copy'}`}></i>
                        </button>
                      </div>
                    )}
                  </div>
                  <button 
                    type="button" 
                    className="modern-btn"
                    style={{ 
                      background: 'rgba(255, 255, 255, 0.2)',
                      border: '1px solid rgba(255, 255, 255, 0.3)',
                      color: 'white',
                      padding: '0.5rem',
                      borderRadius: '8px',
                      width: '36px',
                      height: '36px'
                    }}
                    onClick={() => setShowCreateModal(false)}
                  >
                    <i className="fas fa-times"></i>
                  </button>
                </div>
                <form onSubmit={handleSaveWindow} onClick={(e) => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
                  <div className="modern-card-body" style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, minHeight: 0 }}>
                    
                    {/* Control en vivo: cerrar el examen y habilitar partes mientras se rinde */}
                    {editingWindow && isWindowLive(editingWindow) && (
                      <div className="mb-4 p-3" style={{ border: '1.5px solid var(--border-color)', borderRadius: '10px', background: 'rgba(30, 41, 85, 0.04)' }}>
                        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                          <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>
                            <i className="fas fa-broadcast-tower text-success me-2"></i>
                            Examen en curso
                          </div>
                          <button
                            type="button"
                            className="modern-btn modern-btn-sm"
                            style={{ backgroundColor: 'var(--danger-color, #dc3545)', borderColor: 'var(--danger-color, #dc3545)', color: '#fff' }}
                            onClick={() => handleCloseWindow(editingWindow)}
                          >
                            <i className="fas fa-stop-circle me-1"></i>
                            Cerrar examen para todos
                          </button>
                        </div>
                        <TimeExtensionPanel
                          windowId={editingWindow.id}
                          onError={(message) => showModal('error', 'Error', message)}
                        />
                        {editingWindow.modoAvanceParte === 'codigo' && (editingWindow.exam?._count?.partes ?? 0) > 1 && (
                          <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--border-color)', fontSize: '0.9rem' }}>
                            Código para pasar de parte:{' '}
                            <span style={{ fontFamily: 'monospace', fontWeight: 'bold', fontSize: '1.1rem', letterSpacing: '2px', color: 'var(--primary-color)' }}>
                              {editingWindow.codigoParte || '—'}
                            </span>
                            <button
                              type="button"
                              className="btn btn-link btn-sm"
                              onClick={() => handleRegeneratePartCode(editingWindow)}
                              title="Generar un código nuevo (el anterior deja de funcionar)"
                            >
                              <i className="fas fa-sync-alt"></i>
                            </button>
                          </div>
                        )}
                        {editingWindow.modoAvanceParte === 'manual' && (editingWindow.exam?._count?.partes ?? 0) > 1 && (
                          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-3 pt-3" style={{ borderTop: '1px solid var(--border-color)' }}>
                            <div className="text-muted" style={{ fontSize: '0.85rem' }}>
                              Partes habilitadas para todos: {editingWindow.partesHabilitadas ?? 1} de {editingWindow.exam._count.partes}
                            </div>
                            {(editingWindow.partesHabilitadas ?? 1) < editingWindow.exam._count.partes && (
                              <button
                                type="button"
                                className="modern-btn modern-btn-primary modern-btn-sm"
                                onClick={() => handleEnableNextPart(editingWindow)}
                                disabled={habilitandoParte}
                              >
                                <i className={`fas ${habilitandoParte ? 'fa-spinner fa-spin' : 'fa-unlock'} me-1`}></i>
                                Habilitar parte {(editingWindow.partesHabilitadas ?? 1) + 1} para todos
                              </button>
                            )}
                          </div>
                        )}
                        {editingWindow.modoAvanceParte === 'manual' && (editingWindow.exam?._count?.partes ?? 0) > 1 && (
                          <WaitingStudentsPanel
                            windowId={editingWindow.id}
                            onError={(message) => showModal('error', 'Error', message)}
                          />
                        )}
                      </div>
                    )}

                    {/* Nombre de la Ventana */}
                    <div className="row mb-4">
                      <div className="col-12">
                        <label className="form-label" style={{ 
                          fontWeight: '600', 
                          color: 'var(--text-color-2)', 
                          marginBottom: '0.4rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          fontSize: '0.9rem'
                        }}>
                          <i className="fas fa-tag text-primary"></i>
                          Nombre de la Ventana *
                        </label>
                        <input 
                          type="text" 
                          className="form-control modern-input"
                          name="nombre"
                          value={formData.nombre}
                          onChange={handleInputChange}
                          placeholder="Ej: Turno Mañana, Grupo A, Recuperatorio, 1er Parcial, etc."
                          required
                          disabled={isSavingWindow}
                          style={{
                            borderRadius: '8px',
                            border: `1px solid ${validationErrors.nombre ? '#dc3545' : 'var(--border-color)'}`,
                            padding: '0.6rem',
                            fontSize: '0.9rem',
                            boxShadow: validationErrors.nombre ? '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' : 'none'
                          }}
                        />
                        <small className="text-muted mt-1" style={{ fontSize: '0.8rem' }}>
                          <i className="fas fa-info-circle me-1"></i>
                          Nombre descriptivo para identificar esta ventana de examen
                        </small>
                      </div>
                    </div>

                    {/* Selección de Examen */}
                    <div className="row mb-4">
                      <div className="col-12">
                        <label className="form-label" style={{ 
                          fontWeight: '600', 
                          color: 'var(--text-color-2)', 
                          marginBottom: '0.4rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          fontSize: '0.9rem'
                        }}>
                          <i className="fas fa-file-alt text-primary"></i>
                          Examen *
                        </label>
                        <select 
                          className="form-select modern-input" 
                          name="examId" 
                          value={formData.examId}
                          onChange={handleInputChange}
                          required
                          disabled={editingWindow || isSavingWindow}
                          style={{
                            borderRadius: '8px',
                            border: `1px solid ${validationErrors.examId ? '#dc3545' : 'var(--border-color)'}`,
                            padding: '0.6rem',
                            fontSize: '0.9rem',
                            boxShadow: validationErrors.examId ? '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' : 'none'
                          }}
                        >
                          <option value="">Selecciona un examen</option>
                          {exams.map(exam => (
                            <option key={exam.id} value={exam.id}>{exam.titulo} (ID: {exam.id})</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Avance entre partes (solo exámenes de varias partes) */}
                    {(exams.find(e => String(e.id) === String(formData.examId))?.partes?.length ?? 0) > 1 && (
                      <div className="mb-4">
                        <label className="form-label" style={{ fontWeight: '600', color: 'var(--text-color-2)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                          Paso entre partes
                        </label>
                        {[
                          { value: 'libre', label: 'Normal', help: 'El alumno continúa con la parte siguiente cuando quiere.' },
                          { value: 'manual', label: 'Habilitación del profesor', help: 'El alumno espera hasta que lo habilites, a todos juntos o a los que elijas.' },
                          { value: 'codigo', label: 'Por código', help: 'El alumno continúa cuando ingresa el código que le dictes.' },
                        ].map(opcion => (
                          <div className="form-check" key={opcion.value}>
                            <input
                              className="form-check-input"
                              type="radio"
                              id={`modoAvanceParte-${opcion.value}`}
                              name="modoAvanceParte"
                              value={opcion.value}
                              checked={formData.modoAvanceParte === opcion.value}
                              onChange={handleInputChange}
                              disabled={isSavingWindow}
                            />
                            <label className="form-check-label" htmlFor={`modoAvanceParte-${opcion.value}`} style={{ fontSize: '0.9rem' }}>
                              <span style={{ fontWeight: 600 }}>{opcion.label}</span>
                              <span className="text-muted"> — {opcion.help}</span>
                            </label>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Selector de seguridad SEB */}
                    <div className="mb-4">
                      <label className="form-label" style={{ fontWeight: '600', color: 'var(--text-color-2)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                        Seguridad de la ventana
                      </label>
                      <div className="d-flex gap-2" role="radiogroup" aria-label="Seguridad de la ventana">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={!formData.usaSEB}
                          onClick={() => setFormData(prev => ({ ...prev, usaSEB: false, kioskMode: 0 }))}
                          disabled={isSavingWindow || (!!editingWindow && editingWindow.estado === 'en_curso')}
                          className="flex-fill text-start p-2"
                          style={{
                            background: !formData.usaSEB ? 'rgba(30, 41, 85, 0.08)' : 'transparent',
                            border: '1.5px solid ' + (!formData.usaSEB ? 'var(--primary-color)' : 'var(--border-color)'),
                            borderRadius: '8px',
                            cursor: isSavingWindow ? 'not-allowed' : 'pointer',
                            color: !formData.usaSEB ? 'var(--primary-color)' : 'var(--text-color-3)',
                          }}
                        >
                          <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.9rem', fontWeight: '600' }}>
                            <i className="fas fa-globe"></i>
                            Estándar
                          </div>
                          <small style={{ fontSize: '0.75rem', opacity: 0.85 }}>Cualquier navegador web</small>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={formData.usaSEB}
                          onClick={() => setFormData(prev => ({ ...prev, usaSEB: true, kioskMode: 1 }))}
                          disabled={isSavingWindow || (!!editingWindow && editingWindow.estado === 'en_curso')}
                          className="flex-fill text-start p-2"
                          style={{
                            background: formData.usaSEB ? 'rgba(30, 41, 85, 0.08)' : 'transparent',
                            border: '1.5px solid ' + (formData.usaSEB ? 'var(--primary-color)' : 'var(--border-color)'),
                            borderRadius: '8px',
                            cursor: isSavingWindow ? 'not-allowed' : 'pointer',
                            color: formData.usaSEB ? 'var(--primary-color)' : 'var(--text-color-3)',
                          }}
                        >
                          <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.9rem', fontWeight: '600' }}>
                            <i className="fas fa-shield-alt"></i>
                            Con SEB
                          </div>
                          <small style={{ fontSize: '0.75rem', opacity: 0.85 }}>Requiere Safe Exam Browser instalado</small>
                        </button>
                      </div>
                    </div>

                    {/* Selector de modo kiosco - Solo visible cuando SEB está activado */}
                    {formData.usaSEB && (
                      <div className="mb-4">
                        <label className="form-label" style={{ fontWeight: '600', color: 'var(--text-color-2)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                          Modo de pantalla
                        </label>
                        <div className="d-flex gap-2" role="radiogroup" aria-label="Modo de pantalla">
                          <button
                            type="button"
                            role="radio"
                            aria-checked={!formData.kioskMode}
                            onClick={() => setFormData(prev => ({ ...prev, kioskMode: 0 }))}
                            disabled={!!editingWindow && editingWindow.estado === 'en_curso'}
                            className="flex-fill text-start p-2"
                            style={{
                              background: !formData.kioskMode ? 'rgba(30, 41, 85, 0.08)' : 'transparent',
                              border: '1.5px solid ' + (!formData.kioskMode ? 'var(--primary-color)' : 'var(--border-color)'),
                              borderRadius: '8px',
                              cursor: 'pointer',
                              color: !formData.kioskMode ? 'var(--primary-color)' : 'var(--text-color-3)',
                            }}
                          >
                            <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.9rem', fontWeight: '600' }}>
                              <i className="fas fa-laptop"></i>
                              Normal
                            </div>
                            <small style={{ fontSize: '0.75rem', opacity: 0.85 }}>El alumno ve la barra de tareas</small>
                          </button>

                          <button
                            type="button"
                            role="radio"
                            aria-checked={!!formData.kioskMode}
                            onClick={() => setFormData(prev => ({ ...prev, kioskMode: 1 }))}
                            disabled={!!editingWindow && editingWindow.estado === 'en_curso'}
                            className="flex-fill text-start p-2"
                            style={{
                              background: formData.kioskMode ? 'rgba(30, 41, 85, 0.08)' : 'transparent',
                              border: '1.5px solid ' + (formData.kioskMode ? 'var(--primary-color)' : 'var(--border-color)'),
                              borderRadius: '8px',
                              cursor: 'pointer',
                              color: formData.kioskMode ? 'var(--primary-color)' : 'var(--text-color-3)',
                            }}
                          >
                            <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.9rem', fontWeight: '600' }}>
                              <i className="fas fa-desktop"></i>
                              Pantalla Completa
                            </div>
                            <small style={{ fontSize: '0.75rem', opacity: 0.85 }}>Sin barra de tareas</small>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Configuración avanzada de SEB */}
                    {formData.usaSEB && (
                      <div className="mb-4">
                        <div className="card" style={{ 
                          backgroundColor: '#f8f9fa', 
                          borderColor: '#e9ecef',
                          borderWidth: '2px'
                        }}>
                          <div className="card-body p-3">
                            <div className="d-flex align-items-center justify-content-between mb-3">
                              <div>
                                <label className="form-check-label mb-0" style={{ fontWeight: '600', fontSize: '1rem' }}>
                                  <i className="fas fa-cogs text-primary me-2"></i>
                                  Configuración Avanzada de SEB
                                </label>
                                <div style={{ fontSize: '0.85rem', color: '#6c757d', marginTop: '0.25rem' }}>
                                  Opciones adicionales de seguridad y comportamiento
                                </div>
                              </div>
                              <div style={{ fontSize: '1.5rem', opacity: 0.3 }}>
                                <i className="fas fa-sliders-h"></i>
                              </div>
                            </div>

                            {/* Probar la configuración: abre el examen en vista previa dentro de SEB */}
                            <div className="mb-3 p-2" style={{ borderRadius: '8px', border: '1px solid #e9ecef', backgroundColor: 'white' }}>
                              <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                                <small className="text-muted" style={{ flex: '1 1 260px' }}>
                                  Probá el examen en SEB como estudiante. Podés responder y editar código; la prueba no crea intentos ni guarda datos.
                                </small>
                                <button
                                  type="button"
                                  className="modern-btn modern-btn-secondary modern-btn-sm"
                                  onClick={handleTestSEBConfig}
                                  disabled={generandoPruebaSEB || !formData.examId}
                                  title={formData.examId ? 'Generar archivo de prueba y abrir SEB' : 'Elegí un examen primero'}
                                >
                                  <i className="fas fa-vial me-1"></i>
                                  {generandoPruebaSEB ? 'Generando...' : 'Probar en SEB'}
                                </button>
                              </div>
                              {pruebaSEB && (
                                <small className="d-block mt-2">
                                  Si SEB no se abrió solo,{' '}
                                  <a href={pruebaSEB.fileUrl} download={pruebaSEB.filename}>descargá el archivo de prueba</a>
                                  {' '}y abrilo. La vista previa vence en 10 minutos.
                                </small>
                              )}
                            </div>

                            {/* Modo de pruebas: desactiva las restricciones al generar el archivo SEB */}
                            <div
                              className="mb-3 p-2"
                              style={{
                                borderRadius: '8px',
                                border: `1px solid ${formData.sebUnsafeMode ? '#ffc107' : '#e9ecef'}`,
                                backgroundColor: formData.sebUnsafeMode ? '#fff3cd' : 'transparent'
                              }}
                            >
                              <div className="form-check form-switch mb-0">
                                <input className="form-check-input" type="checkbox" id="sebUnsafeMode" name="sebUnsafeMode" checked={formData.sebUnsafeMode} onChange={handleInputChange} />
                                <label className="form-check-label" htmlFor="sebUnsafeMode" style={{ fontWeight: 600 }}>
                                  <i className={`fas ${formData.sebUnsafeMode ? 'fa-exclamation-triangle text-warning' : 'fa-flask text-secondary'} me-2`}></i>
                                  Modo de pruebas (sin restricciones)
                                </label>
                              </div>
                              {formData.sebUnsafeMode && (
                                <small className="d-block mt-1" style={{ color: '#856404' }}>
                                  SEB se abre sin bloquear teclado, portapapeles ni otras aplicaciones. Usalo solo para probar la configuración, nunca en un examen real.
                                </small>
                              )}
                            </div>

                            {/* Navegación */}
                            <div className="mb-3">
                              <h6 style={{ color: 'var(--text-color-2)', marginBottom: '0.75rem', fontWeight: '600', fontSize: '0.9rem' }}>
                                <i className="fas fa-share-alt me-2"></i>Navegación
                              </h6>
                              <div className="row">
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowQuit" name="sebAllowQuit" checked={formData.sebAllowQuit} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowQuit">Permitir salir de SEB</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowReload" name="sebAllowReload" checked={formData.sebAllowReload} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowReload">Permitir recargar página</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowBrowsingBackForward" name="sebAllowBrowsingBackForward" checked={formData.sebAllowBrowsingBackForward} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowBrowsingBackForward">Permitir atrás/adelante</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowAddressBar" name="sebAllowAddressBar" checked={formData.sebAllowAddressBar} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowAddressBar">Mostrar barra de direcciones</label>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Teclado */}
                            <div className="mb-3">
                              <h6 style={{ color: 'var(--text-color-2)', marginBottom: '0.75rem', fontWeight: '600', fontSize: '0.9rem' }}>
                                <i className="fas fa-keyboard me-2"></i>Teclado
                              </h6>
                              <div className="row">
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnableEsc" name="sebEnableEsc" checked={formData.sebEnableEsc} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnableEsc">Habilitar Esc</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnableAltTab" name="sebEnableAltTab" checked={formData.sebEnableAltTab} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnableAltTab">Habilitar Alt+Tab</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnableAltEsc" name="sebEnableAltEsc" checked={formData.sebEnableAltEsc} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnableAltEsc">Habilitar Alt+Esc</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnableAltF4" name="sebEnableAltF4" checked={formData.sebEnableAltF4} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnableAltF4">Habilitar Alt+F4</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnableStartMenu" name="sebEnableStartMenu" checked={formData.sebEnableStartMenu} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnableStartMenu">Habilitar menú inicio</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnableCtrlEsc" name="sebEnableCtrlEsc" checked={formData.sebEnableCtrlEsc} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnableCtrlEsc">Habilitar Ctrl+Esc</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnableRightMouse" name="sebEnableRightMouse" checked={formData.sebEnableRightMouse} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnableRightMouse">Habilitar clic derecho</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnablePrintScreen" name="sebEnablePrintScreen" checked={formData.sebEnablePrintScreen} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnablePrintScreen">Habilitar Print Screen</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnableFunctionKeys" name="sebEnableFunctionKeys" checked={formData.sebEnableFunctionKeys} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnableFunctionKeys">Habilitar teclas F1-F12</label>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Seguridad */}
                            <div className="mb-3">
                              <h6 style={{ color: 'var(--text-color-2)', marginBottom: '0.75rem', fontWeight: '600', fontSize: '0.9rem' }}>
                                <i className="fas fa-shield-alt me-2"></i>Seguridad
                              </h6>
                              <div className="row">
                                <div className="col-md-6 mb-2">
                                  <label className="form-label" style={{ fontSize: '0.85rem' }}>Política de portapapeles</label>
                                  <select className="form-select form-select-sm" name="sebClipboardPolicy" value={formData.sebClipboardPolicy} onChange={handleInputChange}>
                                    <option value={0}>Permitir todo</option>
                                    <option value={1}>Bloquear entrada</option>
                                    <option value={2}>Bloquear todo</option>
                                  </select>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check mt-4">
                                    <input className="form-check-input" type="checkbox" id="sebCreateNewDesktop" name="sebCreateNewDesktop" checked={formData.sebCreateNewDesktop} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebCreateNewDesktop">Crear nuevo escritorio</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebLockOnMessageSocketClose" name="sebLockOnMessageSocketClose" checked={formData.sebLockOnMessageSocketClose} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebLockOnMessageSocketClose">Bloquear al cerrar conexión</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowSwitchToApplications" name="sebAllowSwitchToApplications" checked={formData.sebAllowSwitchToApplications} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowSwitchToApplications">Permitir cambiar aplicaciones</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowDeveloperConsole" name="sebAllowDeveloperConsole" checked={formData.sebAllowDeveloperConsole} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowDeveloperConsole">Permitir consola de desarrollo</label>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Archivos */}
                            <div className="mb-3">
                              <h6 style={{ color: 'var(--text-color-2)', marginBottom: '0.75rem', fontWeight: '600', fontSize: '0.9rem' }}>
                                <i className="fas fa-file-alt me-2"></i>Archivos
                              </h6>
                              <div className="row">
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowDownloads" name="sebAllowDownloads" checked={formData.sebAllowDownloads} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowDownloads">Permitir descargas</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowUploads" name="sebAllowUploads" checked={formData.sebAllowUploads || examenPideArchivos} disabled={examenPideArchivos} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowUploads">Permitir subir archivos</label>
                                    {examenPideArchivos && (
                                      <div className="form-text">El examen tiene preguntas de archivo adjunto: SEB deja subir archivos para que el alumno pueda responderlas.</div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Aplicaciones permitidas */}
                            <div className="mb-3">
                              <h6 style={{ color: 'var(--text-color-2)', marginBottom: '0.75rem', fontWeight: '600', fontSize: '0.9rem' }}>
                                <i className="fas fa-th-large me-2"></i>Aplicaciones permitidas
                              </h6>
                              <div className="row">
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowZoom" name="sebAllowZoom" checked={formData.sebAllowZoom} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowZoom">Permitir Zoom</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebAllowTeams" name="sebAllowTeams" checked={formData.sebAllowTeams} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebAllowTeams">Permitir Microsoft Teams</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebEnableTaskManager" name="sebEnableTaskManager" checked={formData.sebEnableTaskManager} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebEnableTaskManager">Permitir Administrador de tareas</label>
                                  </div>
                                </div>
                                <div className="col-md-6 mb-2">
                                  <div className="form-check">
                                    <input className="form-check-input" type="checkbox" id="sebBrowserWindowAllowMinimize" name="sebBrowserWindowAllowMinimize" checked={formData.sebBrowserWindowAllowMinimize} onChange={handleInputChange} />
                                    <label className="form-check-label" htmlFor="sebBrowserWindowAllowMinimize">Permitir minimizar la ventana</label>
                                  </div>
                                </div>
                              </div>
                              {(formData.sebAllowZoom || formData.sebAllowTeams || formData.sebEnableTaskManager) && (
                                <small className="text-muted d-block">
                                  Permitir otras aplicaciones habilita cambiar de aplicación dentro de SEB. El Administrador de tareas además desactiva el escritorio aparte.
                                </small>
                              )}
                            </div>

                            {/* URLs y contraseñas */}
                            <div className="mb-2">
                              <h6 style={{ color: 'var(--text-color-2)', marginBottom: '0.75rem', fontWeight: '600', fontSize: '0.9rem' }}>
                                <i className="fas fa-link me-2"></i>URLs y Contraseñas
                              </h6>
                              <div className="row">
                                <div className="col-12 mb-2">
                                  <label className="form-label" style={{ fontSize: '0.85rem' }}>URL de salida (al salir de SEB)</label>
                                  <input type="text" className="form-control form-control-sm" name="sebQuitUrl" value={formData.sebQuitUrl} onChange={handleInputChange} placeholder="https://..." />
                                </div>
                                <div className="col-md-6 mb-2">
                                  <label className="form-label" style={{ fontSize: '0.85rem' }}>Contraseña de salida</label>
                                  <input type="text" className="form-control form-control-sm" name="sebQuitPassword" value={formData.sebQuitPassword} onChange={handleInputChange} placeholder="Se genera una contraseña aleatoria al activar SEB" />
                                </div>
                                <div className="col-md-6 mb-2">
                                  <label className="form-label" style={{ fontSize: '0.85rem' }}>Contraseña de configuración</label>
                                  <input type="text" className="form-control form-control-sm" name="sebSettingsPassword" value={formData.sebSettingsPassword} onChange={handleInputChange} placeholder="Se genera una contraseña aleatoria al activar SEB" />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Selector de tipo de ventana */}
                    <div className="mb-4">
                      <label className="form-label" style={{ fontWeight: '600', color: 'var(--text-color-2)', marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                        Tipo de ventana
                      </label>
                      <div className="d-flex gap-2" role="radiogroup" aria-label="Tipo de ventana">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={!formData.sinTiempo}
                          onClick={() => {
                            setFormData(prev => ({ ...prev, sinTiempo: false }));
                            setValidationErrors(prev => ({ ...prev, sinTiempo: false, fechaInicio: false, duracion: false }));
                          }}
                          disabled={isSavingWindow || (!!editingWindow && (editingWindow.estado === 'en_curso' || editingWindow.estado === 'finalizada'))}
                          className="flex-fill text-start p-2"
                          style={{
                            background: !formData.sinTiempo ? 'rgba(30, 41, 85, 0.08)' : 'transparent',
                            border: '1.5px solid ' + (!formData.sinTiempo ? 'var(--primary-color)' : 'var(--border-color)'),
                            borderRadius: '8px',
                            cursor: isSavingWindow ? 'not-allowed' : 'pointer',
                            color: !formData.sinTiempo ? 'var(--primary-color)' : 'var(--text-color-3)',
                          }}
                        >
                          <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.9rem', fontWeight: '600' }}>
                            <i className="fas fa-clock"></i>
                            Horario específico
                          </div>
                          <small style={{ fontSize: '0.75rem', opacity: 0.85 }}>Fecha, hora y duración definidas</small>
                        </button>

                        <button
                          type="button"
                          role="radio"
                          aria-checked={formData.sinTiempo}
                          onClick={() => {
                            setFormData(prev => ({ ...prev, sinTiempo: true }));
                            setValidationErrors(prev => ({ ...prev, sinTiempo: false, fechaInicio: false, duracion: false }));
                          }}
                          disabled={isSavingWindow || (!!editingWindow && (editingWindow.estado === 'en_curso' || editingWindow.estado === 'finalizada'))}
                          className="flex-fill text-start p-2"
                          style={{
                            background: formData.sinTiempo ? 'rgba(30, 41, 85, 0.08)' : 'transparent',
                            border: '1.5px solid ' + (formData.sinTiempo ? 'var(--primary-color)' : 'var(--border-color)'),
                            borderRadius: '8px',
                            cursor: isSavingWindow ? 'not-allowed' : 'pointer',
                            color: formData.sinTiempo ? 'var(--primary-color)' : 'var(--text-color-3)',
                          }}
                        >
                          <div className="d-flex align-items-center gap-2" style={{ fontSize: '0.9rem', fontWeight: '600' }}>
                            <i className="fas fa-infinity"></i>
                            Sin límite de tiempo
                          </div>
                          <small style={{ fontSize: '0.75rem', opacity: 0.85 }}>Activa sin horarios específicos</small>
                        </button>
                      </div>
                    </div>

                    {/* Configuración de horarios */}
                    {!formData.sinTiempo && (
                      <div className="mb-4">
                        <h6 style={{ color: 'var(--text-color-2)', marginBottom: '1rem', fontWeight: '600' }}>
                          <i className="fas fa-clock text-primary me-2"></i>
                          Configuración de Horarios
                        </h6>
                        <div className="row">
                          <div className="col-md-6 mb-3">
                            <label className="form-label" style={{ 
                              fontWeight: '600', 
                              color: 'var(--text-color-2)', 
                              marginBottom: '0.4rem',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              fontSize: '0.9rem'
                            }}>
                              <i className="fas fa-calendar-day text-primary"></i>
                              Fecha y Hora de Inicio *
                            </label>
                            <input 
                              type="datetime-local" 
                              className="form-control modern-input"
                              name="fechaInicio"
                              value={formData.fechaInicio}
                              onChange={handleInputChange}
                              required={!formData.sinTiempo}
                              disabled={isSavingWindow || (!!editingWindow && editingWindow.estado === 'en_curso')}
                              style={{
                                borderRadius: '8px',
                                border: `1px solid ${validationErrors.fechaInicio ? '#dc3545' : 'var(--border-color)'}`,
                                padding: '0.6rem',
                                fontSize: '0.9rem',
                                boxShadow: validationErrors.fechaInicio ? '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' : 'none'
                              }}
                            />
                          </div>
                          <div className="col-md-6 mb-3">
                            <label className="form-label" style={{ 
                              fontWeight: '600', 
                              color: 'var(--text-color-2)', 
                              marginBottom: '0.4rem',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              fontSize: '0.9rem'
                            }}>
                              <i className="fas fa-hourglass-half text-primary"></i>
                              Duración (minutos) *
                            </label>
                            <input 
                              type="number" 
                              className="form-control modern-input"
                              name="duracion"
                              value={formData.duracion}
                              onChange={handleInputChange}
                              min="1"
                              max="9999"
                              required={!formData.sinTiempo}
                              disabled={isSavingWindow}
                              style={{
                                borderRadius: '8px',
                                border: `1px solid ${validationErrors.duracion ? '#dc3545' : 'var(--border-color)'}`,
                                padding: '0.6rem',
                                boxShadow: validationErrors.duracion ? '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' : 'none',
                                fontSize: '0.9rem'
                              }}
                            />
                            {editingWindow && editingWindow.estado === 'en_curso' && formData.duracion && (
                              <div className="mt-2 p-2" style={{
                                backgroundColor: validateEndTimeNotPast(editingWindow.fechaInicio, formData.duracion) ? '#e3f2fd' : '#ffebee',
                                borderRadius: '6px',
                                border: `1px solid ${validateEndTimeNotPast(editingWindow.fechaInicio, formData.duracion) ? '#2196f3' : '#f44336'}`
                              }}>
                                <small style={{ color: validateEndTimeNotPast(editingWindow.fechaInicio, formData.duracion) ? '#1565c0' : '#c62828' }}>
                                  <i className={`fas me-1 ${validateEndTimeNotPast(editingWindow.fechaInicio, formData.duracion) ? 'fa-info-circle' : 'fa-exclamation-triangle'}`}></i>
                                  <strong>
                                    {validateEndTimeNotPast(editingWindow.fechaInicio, formData.duracion) 
                                      ? 'Nueva hora de finalización:' 
                                      : 'ADVERTENCIA - Hora ya pasada:'}
                                  </strong> {calculateEndTime(editingWindow.fechaInicio, formData.duracion)}
                                </small>
                              </div>
                            )}
                          </div>
                        </div>

                        {formData.fechaInicio && (
                          <div className="mt-3">
                            <label className="form-label" style={{ fontWeight: '600', color: 'var(--text-color-2)', marginBottom: '0.4rem', fontSize: '0.9rem' }}>
                              <i className="fas fa-calendar-day text-primary me-2"></i>
                              Vista del día
                            </label>
                            <div className="modern-card" style={{ height: '220px', padding: '0.5rem' }}>
                              <Calendar
                                localizer={localizer}
                                culture="es"
                                events={dayPreviewEvents}
                                startAccessor="start"
                                endAccessor="end"
                                date={new Date(formData.fechaInicio)}
                                view="day"
                                toolbar={false}
                                eventPropGetter={dayPreviewEventPropGetter}
                                style={{ height: '100%' }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Configuración general */}
                    <div className="mb-4">
                      <h6 style={{ color: 'var(--text-color-2)', marginBottom: '1rem', fontWeight: '600' }}>
                        <i className="fas fa-cog text-primary me-2"></i>
                        Configuración General
                      </h6>
                      <div className="row">
                        <div className="col-md-6 mb-3">
                          <label className="form-label" style={{ 
                            fontWeight: '600', 
                            color: 'var(--text-color-2)', 
                            marginBottom: '0.4rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            fontSize: '0.9rem'
                          }}>
                            <i className="fas fa-users text-primary"></i>
                            Cupo Máximo *
                          </label>
                          <input 
                            type="number" 
                            className="form-control modern-input"
                            name="cupoMaximo"
                            value={formData.cupoMaximo}
                            onChange={handleInputChange}
                            min={editingWindow
                              ? (typeof editingWindow?.inscritosCount === 'number'
                                  ? editingWindow.inscritosCount
                                  : (Array.isArray(editingWindow?.inscripciones)
                                      ? editingWindow.inscripciones.filter(i => i && (i.cancelledAt == null && i.canceledAt == null)).length
                                      : 1))
                              : 1}
                            max="9999"
                            required
                            disabled={isSavingWindow || (!!editingWindow && editingWindow.estado === 'en_curso')}
                            style={{
                              borderRadius: '8px',
                              border: `1px solid ${validationErrors.cupoMaximo ? '#dc3545' : 'var(--border-color)'}`,
                              padding: '0.6rem',
                              boxShadow: validationErrors.cupoMaximo ? '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' : 'none',
                              fontSize: '0.9rem'
                            }}
                          />
                        </div>
                        <div className="col-md-6 mb-3">
                          <label className="form-label" style={{ 
                            fontWeight: '600', 
                            color: 'var(--text-color-2)', 
                            marginBottom: '0.4rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            fontSize: '0.9rem'
                          }}>
                            <i className="fas fa-laptop text-primary"></i>
                            Modalidad *
                          </label>
                          <select 
                            className="form-select modern-input" 
                            name="modalidad" 
                            value={formData.modalidad}
                            onChange={handleInputChange}
                            required
                            disabled={isSavingWindow || (!!editingWindow && editingWindow.estado === 'en_curso')}
                            style={{
                              borderRadius: '8px',
                              border: `1px solid ${validationErrors.modalidad ? '#dc3545' : 'var(--border-color)'}`,
                              padding: '0.6rem',
                              fontSize: '0.9rem',
                              boxShadow: validationErrors.modalidad ? '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' : 'none'
                            }}
                          >
                            <option value="remoto">🌐 Remoto</option>
                            <option value="presencial">🏢 Presencial</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Notas adicionales */}
                    <div className="mb-3">
                      <label className="form-label" style={{ 
                        fontWeight: '600', 
                        color: 'var(--text-color-2)', 
                        marginBottom: '0.4rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        fontSize: '0.9rem'
                      }}>
                        <i className="fas fa-sticky-note text-primary"></i>
                        Notas/Instrucciones Adicionales
                      </label>
                      <textarea 
                        className="form-control modern-input"
                        name="notas"
                        value={formData.notas}
                        onChange={(e) => {
                          handleInputChange(e);
                          adjustTextareaHeight(e.target);
                        }}
                        rows="3"
                        placeholder={formData.sinTiempo 
                          ? "Instrucciones especiales para la ventana sin tiempo (opcional)..." 
                          : "Instrucciones adicionales para los estudiantes (opcional)..."
                        }
                        disabled={isSavingWindow}
                        style={{
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          padding: '0.6rem',
                          fontSize: '0.9rem',
                          resize: 'none',
                          minHeight: '80px',
                          maxHeight: '200px',
                          overflowY: 'hidden'
                        }}
                      />
                    </div>
                  </div>
                  <div className="modern-card-footer" style={{
                    padding: '1rem 1.5rem',
                    borderTop: '1px solid var(--border-color)',
                    background: '#fafbfc',
                    borderRadius: '0 0 16px 16px',
                    display: 'flex',
                    gap: '0.75rem',
                    justifyContent: 'flex-end',
                    flexShrink: 0
                  }}>
                    {editingWindow && (
                      <button
                        type="button"
                        className="modern-btn modern-btn-secondary"
                        onClick={() => navigate(`/exam-windows/${editingWindow.id}/results`)}
                      >
                        <i className="fas fa-trophy me-2"></i>
                        Ver Resultados / Corregir
                      </button>
                    )}
                    <button
                      type="submit"
                      className="modern-btn modern-btn-primary"
                      style={{ minWidth: '120px' }}
                      disabled={isSavingWindow}
                    >
                      {isSavingWindow ? (
                        <>
                          <div className="spinner-border spinner-border-sm me-2" role="status"></div>
                          <span>{editingWindow ? 'Actualizando...' : 'Creando...'}</span>
                        </>
                      ) : (
                        <>
                          <i className={`fas ${editingWindow ? 'fa-edit' : 'fa-plus'} me-2`}></i>
                          {editingWindow ? 'Actualizar' : 'Crear'} Ventana
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      <Modal
        show={modal.show}
        onClose={closeModal}
        onConfirm={modal.onConfirm}
        title={modal.title}
        message={modal.message}
        type={modal.type}
        showCancel={modal.showCancel}
        confirmText={modal.confirmText || 'Aceptar'}
        cancelText="Cancelar"
      />
    </div>
  );
}