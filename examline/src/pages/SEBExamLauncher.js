import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createSEBDownload } from '../services/api';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../styles/base.css';

export default function SEBExamLauncher() {
  const navigate = useNavigate();
  const token = localStorage.getItem('token');
  const [searchParams] = useSearchParams();
  const [sebUrl, setSebUrl] = useState(null);
  const [fileUrl, setFileUrl] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [launchError, setLaunchError] = useState('');
  
  const examId = searchParams.get('examId');
  const windowId = searchParams.get('windowId');

  useEffect(() => {
    // Lanzar SEB automáticamente al cargar la página
    let cancelled = false;
    const launchSEB = async () => {
      try {
        if (!examId || !windowId) {
          throw new Error('Faltan datos del examen o de la ventana.');
        }
        if (!token) {
          throw new Error('La sesión venció. Volvé a iniciar sesión para abrir el examen.');
        }

        const data = await createSEBDownload(examId, windowId, token);
        if (!data.sebUrl || !data.fileUrl) {
          throw new Error('El backend no devolvió los enlaces de apertura y descarga del archivo SEB.');
        }
        if (cancelled) return;

        setSebUrl(data.sebUrl);
        setFileUrl(data.fileUrl);
        const link = document.createElement("a");
        link.href = data.sebUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
      } catch (error) {
        console.error("Error generando o abriendo el .seb:", error);
        if (!cancelled) {
          setLaunchError(error.message || 'No se pudo preparar la apertura de Safe Exam Browser.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    launchSEB();
    return () => {
      cancelled = true;
    };
  }, [examId, windowId, token]);

  const handleReturnToInscriptions = () => {
    // Limpiar la bandera de SEB abierto
    sessionStorage.removeItem('openedSEB');
    // Volver a mis inscripciones
    navigate('/student-exam');
  };

  return (
    <div className="container-fluid min-vh-100 d-flex align-items-center justify-content-center" 
         style={{ 
           background: 'linear-gradient(135deg, var(--primary-color) 0%, var(--secondary-color) 100%)',
           padding: '2rem'
         }}>
      <div className="modern-card" style={{ maxWidth: '600px', width: '100%' }}>
        <div className="modern-card-body text-center p-5">
          {/* Ícono principal */}
          <div className="mb-4">
            <div style={{
              width: '100px',
              height: '100px',
              margin: '0 auto',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--primary-color) 0%, var(--secondary-color) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 10px 30px rgba(30, 41, 85, 0.3)'
            }}>
              <i className="fas fa-shield-alt" style={{ fontSize: '3rem', color: 'white' }}></i>
            </div>
          </div>

          {/* Título */}
          <h2 className="mb-3" style={{ 
            color: 'var(--text-color-2)', 
            fontWeight: 'bold',
            fontSize: '1.8rem'
          }}>
            Examen en Safe Exam Browser
          </h2>

          {/* Estado de lanzamiento */}
          {isLoading ? (
            <>
              <div className="mb-4">
                <div className="modern-spinner mb-3"></div>
                <p className="text-muted mb-0">
                  Abriendo Safe Exam Browser...
                </p>
              </div>
            </>
          ) : launchError ? (
            <div className="alert alert-danger" role="alert">
              <p className="mb-3">{launchError}</p>
              <button
                type="button"
                className="modern-btn modern-btn-primary me-2"
                onClick={() => window.location.reload()}
              >
                Reintentar
              </button>
              <button
                type="button"
                className="modern-btn modern-btn-secondary"
                onClick={handleReturnToInscriptions}
              >
                Volver a Mis Inscripciones
              </button>
            </div>
          ) : (
            <>
              <div className="d-grid gap-2 mb-4">
                {sebUrl && (
                  <button
                    type="button"
                    className="modern-btn modern-btn-primary modern-btn-lg"
                    onClick={() => {
                      window.location.href = sebUrl;
                    }}
                  >
                    <i className="fas fa-shield-alt me-2"></i>
                    Abrir en Safe Exam Browser
                  </button>
                )}
                {fileUrl && (
                  <a className="modern-btn modern-btn-secondary" href={fileUrl} download>
                    <i className="fas fa-download me-2"></i>
                    Descargar archivo SEB
                  </a>
                )}
              </div>
              {/* Mensaje principal */}
              <div className="alert alert-info d-flex align-items-start mb-4" style={{
                backgroundColor: '#e3f2fd',
                border: '1px solid #2196f3',
                borderRadius: '12px',
                padding: '1.5rem'
              }}>
                <i className="fas fa-info-circle text-primary me-3" style={{ fontSize: '1.5rem', marginTop: '0.2rem' }}></i>
                <div className="text-start">
                  <h5 className="mb-2" style={{ color: '#1565c0', fontWeight: '600' }}>
                    Safe Exam Browser se está abriendo
                  </h5>
                  <p className="mb-0" style={{ color: '#1976d2', fontSize: '0.95rem' }}>
                    Si el navegador no abrió Safe Exam Browser automáticamente, presiona «Abrir en Safe Exam Browser».
                    Si tampoco funciona, verifica que SEB esté instalado y permitido por el navegador.
                  </p>
                </div>
              </div>

              {/* Instrucciones */}
              <div className="mb-4">
                <h5 className="mb-3" style={{ color: 'var(--text-color-2)', fontWeight: '600' }}>
                  📋 Instrucciones Importantes
                </h5>
                <div className="text-start">
                  <div className="mb-3 p-3" style={{
                    backgroundColor: '#f8f9fa',
                    borderRadius: '8px',
                    border: '1px solid #e9ecef'
                  }}>
                    <div className="d-flex align-items-start mb-2">
                      <i className="fas fa-check-circle text-success me-2" style={{ marginTop: '0.2rem' }}></i>
                      <p className="mb-0">
                        <strong>Durante el examen:</strong> Permanece en Safe Exam Browser hasta finalizar
                      </p>
                    </div>
                  </div>
                  <div className="mb-3 p-3" style={{
                    backgroundColor: '#f8f9fa',
                    borderRadius: '8px',
                    border: '1px solid #e9ecef'
                  }}>
                    <div className="d-flex align-items-start mb-2">
                      <i className="fas fa-exclamation-triangle text-warning me-2" style={{ marginTop: '0.2rem' }}></i>
                      <p className="mb-0">
                        <strong>Al terminar:</strong> Cierra Safe Exam Browser según las instrucciones del profesor
                      </p>
                    </div>
                  </div>
                  <div className="p-3" style={{
                    backgroundColor: '#fff3cd',
                    borderRadius: '8px',
                    border: '1px solid #ffc107'
                  }}>
                    <div className="d-flex align-items-start">
                      <i className="fas fa-undo text-warning me-2" style={{ marginTop: '0.2rem' }}></i>
                      <p className="mb-0">
                        <strong>Después del examen:</strong> Vuelve aquí y presiona el botón de abajo para regresar a tus inscripciones
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Botón para volver */}
              <div className="mt-4">
                <button 
                  className="modern-btn modern-btn-primary modern-btn-lg"
                  onClick={handleReturnToInscriptions}
                  style={{
                    padding: '1rem 2rem',
                    fontSize: '1.1rem',
                    fontWeight: '600'
                  }}
                >
                  <i className="fas fa-arrow-left me-2"></i>
                  Volver a Mis Inscripciones
                </button>
              </div>

              {/* Nota adicional */}
              <div className="mt-4">
                <small className="text-muted">
                  <i className="fas fa-lightbulb me-1"></i>
                  Presiona este botón solo después de completar tu examen en SEB
                </small>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
