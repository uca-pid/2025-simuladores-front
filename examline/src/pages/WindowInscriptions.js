import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import BackToMainButton from '../components/BackToMainButton';
import Modal from '../components/Modal';
import 'bootstrap/dist/css/bootstrap.min.css';
import './WindowInscriptions.css';

// Función auxiliar para convertir fechas del servidor a zona horaria local automáticamente
// eslint-disable-next-line no-unused-vars
const adjustDateFromServer = (serverDateString) => {
  // JavaScript maneja automáticamente la conversión de UTC a zona horaria local
  return new Date(serverDateString);
};

const API_BASE_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:4000';

export default function WindowInscriptionsPage() {
  const { windowId } = useParams();
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [examWindow, setExamWindow] = useState(null);
  const [inscriptions, setInscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [modal, setModal] = useState({
    show: false,
    type: 'info',
    title: '',
    message: '',
    onConfirm: null,
    showCancel: false
  });

  // Verificar que es profesor y cargar los datos
  useEffect(() => {
    if (!user || user.rol !== 'professor') {
      navigate('/');
      return;
    }
    loadData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, navigate, windowId, token]);

  // Un error de carga no se muestra como "sin inscripciones": se distingue y
  // se ofrece reintentar.
  const loadData = async () => {
    try {
      setLoading(true);
      setLoadError('');

      if (!token) {
        console.error('No token available in loadData');
        navigate('/login');
        return;
      }

      // Cargar información de la ventana
      const windowResponse = await fetch(`${API_BASE_URL}/exam-windows/profesor`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (windowResponse.status === 401) {
        console.error('Token expirado en loadData');
        navigate('/login');
        return;
      }
      if (!windowResponse.ok) {
        setLoadError('No se pudo cargar la ventana de examen.');
        return;
      }

      const windows = await windowResponse.json();
      const window = windows.find(w => w.id === parseInt(windowId));
      if (!window) {
        navigate('/exam-windows');
        return;
      }
      setExamWindow(window);

      // Cargar inscripciones
      const inscriptionsResponse = await fetch(`${API_BASE_URL}/inscriptions/ventana/${windowId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (inscriptionsResponse.status === 401) {
        console.error('Token expirado al cargar inscripciones');
        navigate('/login');
        return;
      }
      if (!inscriptionsResponse.ok) {
        setLoadError('No se pudieron cargar las inscripciones.');
        return;
      }

      const inscriptionsData = await inscriptionsResponse.json();
      setInscriptions(inscriptionsData);
    } catch (error) {
      console.error('Error cargando datos:', error);
      setLoadError('Error de conexión al cargar las inscripciones.');
    } finally {
      setLoading(false);
    }
  };

  const showModal = (type, title, message, onConfirm = null, showCancel = false) => {
    setModal({ show: true, type, title, message, onConfirm, showCancel });
  };

  const closeModal = () => {
    setModal(prev => ({ ...prev, show: false }));
  };

  const handleCopyCodigo = async () => {
    try {
      await navigator.clipboard.writeText(examWindow.codigo);
      showModal('success', 'Copiado', 'Código copiado al portapapeles');
    } catch (error) {
      console.error('Error copiando código:', error);
    }
  };

  const handleRemoveInscription = (inscription) => {
    showModal(
      'confirm',
      'Dar de baja inscripción',
      `¿Seguro que deseas dar de baja a "${inscription.user.nombre}" de esta ventana? El cupo se liberará automáticamente.`,
      async () => {
        // Primero se cierra la confirmación: si se cierra después, también se
        // cierra en el acto el aviso de éxito o de error
        closeModal();
        try {
          const response = await fetch(`${API_BASE_URL}/inscriptions/${inscription.id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
          });

          if (response.ok) {
            showModal('success', '¡Éxito!', 'Inscripción dada de baja correctamente');
            loadData();
          } else {
            const errorData = await response.json();
            showModal('error', 'Error', errorData.error || 'Error al dar de baja la inscripción');
          }
        } catch (error) {
          console.error('Error dando de baja inscripción:', error);
          showModal('error', 'Error', 'Error de conexión');
        }
      },
      true
    );
  };

  if (loading) {
    return (
      <div className="container py-5">
        <div className="window-inscriptions-loading-state">
          <div className="loading-container">
            <div className="modern-spinner"></div>
            <p>Cargando inscripciones...</p>
          </div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="container py-5">
        <div className="window-inscriptions-error-state">
          <div className="empty-state">
            <div className="empty-icon">
              <i className="fas fa-exclamation-triangle"></i>
            </div>
            <h4 className="empty-title">No se pudieron cargar los datos</h4>
            <p className="empty-subtitle">{loadError}</p>
            <button className="modern-btn modern-btn-primary" onClick={loadData}>
              <i className="fas fa-redo me-2"></i>
              Reintentar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!examWindow) {
    return (
      <div className="container py-5">
        <div className="window-inscriptions-error-state">
          <div className="empty-state">
            <div className="empty-icon">
              <i className="fas fa-exclamation-triangle"></i>
            </div>
            <h4 className="empty-title">Ventana no encontrada</h4>
            <p className="empty-subtitle">
              La ventana de examen solicitada no existe o no tienes permisos para verla.
            </p>
            <BackToMainButton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-5">
      <div className="modern-card mb-4">
        <div className="modern-card-header">
          <div className="window-inscriptions-header">
            <div className="header-content-section">
              <h1 className="page-title mb-0">
                <i className="fas fa-users me-2 me-lg-3"></i>
                <span className="title-text">
                  <span className="d-none d-sm-inline">Inscripciones - </span>
                  <span className="exam-title-text">{examWindow.exam.titulo}</span>
                </span>
              </h1>
            </div>
            <div className="header-actions-section">
              <div className="header-actions">
                <button 
                  className="modern-btn modern-btn-secondary compact-btn me-3" 
                  onClick={() => navigate(`/exam-windows?examId=${examWindow.exam.id}`)}
                  title="Volver a Ventanas de Examen"
                >
                  <i className="fas fa-arrow-left me-2"></i>
                  <span className="btn-text">
                    <span className="d-none d-lg-inline">Ventanas de Examen</span>
                    <span className="d-lg-none">Ventanas</span>
                  </span>
                </button>
                <BackToMainButton />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Código de acceso para compartir con los alumnos */}
      <div className="modern-card mb-4">
        <div className="modern-card-body">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div>
              <h6 className="mb-1">
                <i className="fas fa-key me-2"></i>
                Código de inscripción
              </h6>
              <p className="text-muted mb-0 small">
                Compartí este código con tus alumnos para que se inscriban a esta ventana.
              </p>
            </div>
            <div className="d-flex align-items-center gap-2">
              <span className="badge bg-secondary fs-5 px-3 py-2" style={{ letterSpacing: '0.1em' }}>
                {examWindow.codigo}
              </span>
              <button
                className="modern-btn modern-btn-secondary"
                onClick={handleCopyCodigo}
                title="Copiar código"
              >
                <i className="fas fa-copy"></i>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Lista de inscripciones */}
      <div className="modern-card">
        <div className="modern-card-header">
          <h3 className="modern-card-title">
            <i className="fas fa-user-graduate me-2"></i>
            Estudiantes Inscriptos ({inscriptions.length})
          </h3>
        </div>
        <div className="modern-card-body">
          {inscriptions.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <i className="fas fa-user-slash"></i>
              </div>
              <h4 className="empty-title">Sin inscripciones</h4>
              <p className="empty-subtitle">
                No hay estudiantes inscriptos en esta ventana de examen.
              </p>
            </div>
          ) : (
            <div className="window-inscriptions-compact-list">
              {inscriptions.map((inscription, index) => (
                <div key={inscription.id} className={`inscription-compact-card fade-in-up`} style={{animationDelay: `${index * 0.1}s`}}>
                  <div className="student-info-section">
                    <div className="student-details">
                      <h6 className="student-name mb-1">{inscription.user.nombre}</h6>
                      <div className="student-meta">
                        <span className="student-email text-muted">
                          <i className="fas fa-envelope me-1"></i>
                          {inscription.user.email}
                        </span>
                        <span className="inscription-date text-muted d-none d-sm-inline">
                          <i className="fas fa-calendar-plus me-1"></i>
                          {new Date(inscription.inscribedAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="attendance-controls-section">
                    <button
                      className="modern-btn modern-btn-danger compact-btn ms-2"
                      onClick={() => handleRemoveInscription(inscription)}
                      title="Dar de baja esta inscripción"
                    >
                      <i className="fas fa-user-minus me-2"></i>
                      <span className="btn-text">Dar de baja</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Component */}
      <Modal
        show={modal.show}
        onClose={closeModal}
        onConfirm={modal.onConfirm}
        title={modal.title}
        message={modal.message}
        type={modal.type}
        showCancel={modal.showCancel}
        confirmText={modal.type === 'confirm' ? 'Confirmar' : 'Aceptar'}
        cancelText="Cancelar"
      />
    </div>
  );
}