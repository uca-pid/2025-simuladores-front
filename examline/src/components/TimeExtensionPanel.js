import React, { useState, useEffect, useCallback } from "react";
import { getExamWindowTime, extendExamWindowTime } from "../services/api";
import SEBAlertIcon from "./SEBAlertIcon";

const formatHora = (fecha) =>
  new Date(fecha).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Seguimiento en vivo de alumnos y, para ventanas con horario, gestión de
 * extensiones de tiempo e historial.
 */
const TimeExtensionPanel = ({ windowId, onError }) => {
  const [tiempo, setTiempo] = useState(null);
  const [minutos, setMinutos] = useState(10);
  const [motivo, setMotivo] = useState('');
  const [destino, setDestino] = useState('todos'); // 'todos' | attemptId del alumno
  const [destinoNombre, setDestinoNombre] = useState(''); // nombre del alumno elegido
  const [enviando, setEnviando] = useState(false);
  const [verHistorial, setVerHistorial] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setTiempo(await getExamWindowTime(windowId));
    } catch (err) {
      console.error('Error cargando el tiempo de la ventana:', err);
    }
  }, [windowId]);

  useEffect(() => {
    cargar();
    const interval = setInterval(cargar, 15000);
    return () => clearInterval(interval);
  }, [cargar]);

  // Si el alumno elegido ya entregó (deja de estar en la lista al refrescar), no
  // se cambia solo a "todos": se avisa y no se deja dar el tiempo, para que los
  // minutos no terminen en toda la ventana sin que el profesor lo note.
  const alumnoYaEntrego = destino !== 'todos' && !!tiempo &&
    !tiempo.alumnos.some(a => String(a.attemptId) === String(destino));

  const elegirDestino = (valor) => {
    setDestino(valor);
    const alumno = tiempo?.alumnos.find(a => String(a.attemptId) === String(valor));
    setDestinoNombre(alumno?.alumno.nombre || '');
  };

  const extender = async (attemptId = destino === 'todos' ? null : Number(destino)) => {
    const cantidad = parseInt(minutos, 10);
    if (!cantidad || cantidad < 1) return;
    // Nunca mandar minutos a un alumno que ya entregó (ni dejar que caigan en "todos")
    if (attemptId != null && !tiempo?.alumnos.some(a => String(a.attemptId) === String(attemptId))) return;

    setEnviando(true);
    try {
      await extendExamWindowTime(windowId, {
        minutos: cantidad,
        motivo,
        attemptId
      });
      setMotivo('');
      await cargar();
    } catch (err) {
      onError?.(err.message || 'No se pudo extender el tiempo');
    } finally {
      setEnviando(false);
    }
  };

  if (!tiempo) return null;
  const tieneTiempo = tiempo.finParaTodos != null;

  return (
    <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--border-color)' }}>
      {tieneTiempo ? (
        <div className="d-flex align-items-center flex-wrap gap-2 mb-2" style={{ fontSize: '0.9rem' }}>
          <i className="fas fa-clock text-primary"></i>
          <span>
            Termina a las <strong>{formatHora(tiempo.finParaTodos)}</strong>
            {tiempo.minutosGlobales > 0 && (
              <span className="text-muted"> (originalmente {formatHora(tiempo.finOriginal)}, +{tiempo.minutosGlobales} min para todos)</span>
            )}
          </span>
        </div>
      ) : (
        <p className="text-muted mb-2" style={{ fontSize: '0.85rem' }}>
          Ventana sin tiempo: seguimiento de alumnos conectados.
        </p>
      )}

      <div className="mt-3">
        <div className="d-flex align-items-center gap-2 mb-2">
          <span className="badge rounded-pill bg-success">
            <i className="fas fa-circle me-1" style={{ fontSize: '0.55rem' }}></i>
            En línea: {tiempo.alumnos.filter(a => a.enLinea).length}
          </span>
          <span className="text-muted" style={{ fontSize: '0.8rem' }}>
            Actividad registrada en los últimos 45 segundos
          </span>
        </div>
        {tiempo.alumnos.some(a => a.enLinea) ? (
          <ul className="list-unstyled mb-0 d-flex flex-column gap-1">
            {tiempo.alumnos.filter(a => a.enLinea).map(a => (
              <li key={a.attemptId} className="d-flex align-items-center justify-content-between gap-2">
                <span style={{ fontSize: '0.9rem' }}>
                  <i className="fas fa-circle text-success me-2" style={{ fontSize: '0.55rem' }}></i>
                  {a.alumno.nombre}
                  <SEBAlertIcon alertas={a.alertasSEB} />
                </span>
                {tieneTiempo && (
                  <button
                    type="button"
                    className="modern-btn modern-btn-primary modern-btn-sm"
                    onClick={() => extender(a.attemptId)}
                    disabled={enviando || !minutos}
                    aria-label={`Dar ${minutos} minutos extra a ${a.alumno.nombre}`}
                  >
                    <i className="fas fa-plus me-1"></i>
                    Dar {minutos} min
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>
            No hay alumnos con actividad reciente.
          </p>
        )}
      </div>

      {tieneTiempo && (
        <>
          {/* div y no form: el panel vive dentro del formulario de la ventana y los
              formularios anidados mandan también el de afuera */}
          <div
            className="d-flex align-items-center flex-wrap gap-2"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
                e.preventDefault();
                extender();
              }
            }}
          >
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Dar</span>
            <input
              type="number"
              className="form-control form-control-sm"
              min={1}
              max={600}
              value={minutos}
              onChange={(e) => setMinutos(e.target.value)}
              style={{ width: '80px' }}
              disabled={enviando}
            />
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>min a</span>
            <select
              className="form-select form-select-sm"
              value={destino}
              onChange={(e) => elegirDestino(e.target.value)}
              style={{ width: 'auto', maxWidth: '220px' }}
              disabled={enviando}
            >
              <option value="todos">todos los alumnos</option>
              {tiempo.alumnos.map(a => (
                <option key={a.attemptId} value={a.attemptId}>
                  {a.alumno.nombre}{a.enLinea ? ' · en línea' : ' · sin actividad reciente'}
                </option>
              ))}
              {alumnoYaEntrego && (
                <option value={destino}>{destinoNombre || 'Alumno'} (ya entregó)</option>
              )}
            </select>
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Motivo (opcional)"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={200}
              style={{ flex: '1 1 160px' }}
              disabled={enviando}
            />
            <button type="button" className="modern-btn modern-btn-primary modern-btn-sm" onClick={() => extender()} disabled={enviando || !minutos || alumnoYaEntrego}>
              <i className="fas fa-plus me-1"></i>
              {enviando ? 'Dando tiempo...' : 'Dar tiempo'}
            </button>
          </div>

          {alumnoYaEntrego && (
            <div className="text-warning mt-1" style={{ fontSize: '0.8rem' }} role="alert">
              <i className="fas fa-exclamation-triangle me-1"></i>
              {destinoNombre || 'Ese alumno'} ya entregó: no se le puede dar más tiempo. Elegí otro alumno o "todos los alumnos".
            </div>
          )}
        </>
      )}

      {tieneTiempo && tiempo.alumnos.some(a => a.minutosIndividuales > 0) && (
        <div className="mt-2" style={{ fontSize: '0.8rem' }}>
          <span className="text-muted">Con tiempo extra propio: </span>
          {tiempo.alumnos.filter(a => a.minutosIndividuales > 0).map(a => (
            <span key={a.attemptId} className="badge bg-light text-dark border me-1">
              {a.alumno.nombre}: hasta {formatHora(a.fin)} (+{a.minutosIndividuales} min)
            </span>
          ))}
        </div>
      )}

      {tiempo.historial.length > 0 && (
        <div className="mt-2">
          <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setVerHistorial(v => !v)}>
            <i className={`fas fa-chevron-${verHistorial ? 'up' : 'down'} me-1`}></i>
            Historial de extensiones ({tiempo.historial.length})
          </button>
          {verHistorial && (
            <ul className="list-unstyled mb-0 mt-1" style={{ fontSize: '0.8rem' }}>
              {tiempo.historial.map(h => (
                <li key={h.id} className="text-muted">
                  {formatHora(h.createdAt)} · +{h.minutos} min a {h.alumno || 'todos'}
                  {h.motivo ? ` · "${h.motivo}"` : ''} · por {h.otorgadoPor}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default TimeExtensionPanel;
