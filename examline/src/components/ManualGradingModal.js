import React, { useState, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import { useManualGrading } from '../hooks/useManualGrading';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../styles/base.css';
import OptionImage from "./OptionImage";
import { textoAlertasSEB } from './SEBAlertIcon';
import { esRespuestaCorrecta, puntosDePregunta, puntosDeTestCase } from '../utils/correccionAutomatica';
import { urlArchivoCloudinary } from '../utils/urlSegura';

const MAIN_FILE_NAMES = { python: 'main.py', javascript: 'main.js', c: 'main.c' };
const getMainFileName = (lenguaje) => MAIN_FILE_NAMES[lenguaje] || 'main.js';

export default function ManualGradingModal({ attemptId, onBack, onSave, onPrev, onNext, hasPrev, hasNext }) {
  const {
    loading,
    attempt,
    executing,
    executionResult,
    setExecutionResult,
    saving,
    referenceFiles,
    loadingReferenceFiles,
    executeCode,
    saveGrade,
  } = useManualGrading(attemptId);

  const programmingPart = attempt?.exam?.partes?.find(p => p.tipo === 'programming');
  const lenguajeProgramacion = programmingPart?.lenguajeProgramacion || attempt?.exam?.lenguajeProgramacion;
  const enunciadoProgramacion = programmingPart?.enunciadoProgramacion || attempt?.exam?.enunciadoProgramacion;
  const partesOrdenadas = [...(attempt?.exam?.partes || [])].sort((a, b) => a.orden - b.orden);
  // Cada parte de programación tiene sus propios archivos (puede haber dos
  // main.py): se muestra a qué parte pertenece cada uno
  const partesProgramacion = partesOrdenadas.filter(p => p.tipo === 'programming');
  const parteDelArchivo = (file) => partesProgramacion.find(p => p.id === file?.partId);
  const nombreArchivo = (file) => {
    const parte = parteDelArchivo(file);
    return partesProgramacion.length > 1 && parte ? `Parte ${parte.orden} · ${file.filename}` : file.filename;
  };

  // Evalúa una pregunta contra la respuesta del alumno. `esCorrecta` es null
  // si la corrección es manual o la pregunta quedó sin responder.
  const evaluarPregunta = (pregunta) => {
    const respuestaRow = attempt?.respuestas?.find(r => r.preguntaId === pregunta.id);
    const respuestaEstudiante = respuestaRow?.valor;
    const sinResponder = respuestaRow === undefined || respuestaEstudiante === null || respuestaEstudiante === undefined;
    const esManual = pregunta.tipo === 'essay' || pregunta.tipo === 'file_upload';

    // Misma lógica que la corrección del back (ver utils/correccionAutomatica.js)
    const esCorrecta = !sinResponder && !esManual ? esRespuestaCorrecta(pregunta, respuestaEstudiante) : null;
    return { respuestaEstudiante, sinResponder, esManual, esCorrecta };
  };

  // Desglose de la nota automática por parte. Se calcula igual que en el backend
  // (puntos obtenidos / puntos posibles de cada parte); la nota final es el
  // promedio simple de las partes.
  const ordenPreguntasIntento = Array.isArray(attempt?.ordenPreguntas) ? attempt.ordenPreguntas : null;
  const desglosePartes = partesOrdenadas.map((parte, i) => {
    if (parte.tipo === 'programming') {
      const casos = Array.isArray(parte.testCases) ? parte.testCases : [];
      // El intento solo guarda los resultados de los tests de la última parte
      const resultados = i === partesOrdenadas.length - 1 && Array.isArray(attempt?.testResults) ? attempt.testResults : null;
      if (!resultados || casos.length === 0) {
        return { parte, icono: 'fa-code', detalle: 'Sin resultados de casos de prueba', porcentaje: null };
      }
      let obtenidos = 0;
      let total = 0;
      let pasados = 0;
      casos.forEach((caso, idx) => {
        const puntos = puntosDeTestCase(caso);
        total += puntos;
        if (resultados[idx]?.passed) {
          obtenidos += puntos;
          pasados++;
        }
      });
      return {
        parte,
        icono: 'fa-code',
        detalle: `${pasados} de ${casos.length} casos de prueba`,
        porcentaje: total > 0 ? (obtenidos / total) * 100 : null,
      };
    }

    const preguntas = (parte.preguntas || []).filter(p => !ordenPreguntasIntento || ordenPreguntasIntento.includes(p.id));
    let obtenidos = 0;
    let total = 0;
    let correctas = 0;
    let corregibles = 0;
    let manuales = 0;
    preguntas.forEach((pregunta) => {
      const { esManual, esCorrecta } = evaluarPregunta(pregunta);
      if (esManual) {
        manuales++;
        return;
      }
      const puntos = puntosDePregunta(pregunta);
      corregibles++;
      total += puntos;
      if (esCorrecta) {
        obtenidos += puntos;
        correctas++;
      }
    });
    const detalleBase = `${correctas} de ${corregibles} preguntas correctas`;
    return {
      parte,
      icono: 'fa-question-circle',
      detalle: manuales > 0 ? `${detalleBase} (+${manuales} de corrección manual)` : detalleBase,
      porcentaje: total > 0 ? (obtenidos / total) * 100 : null,
      manuales,
    };
  });
  // Preguntas de desarrollo/archivo: la nota automática no las cuenta, así que
  // no puede usarse como nota final sin que el profesor las corrija.
  const preguntasManuales = desglosePartes.reduce((suma, d) => suma + (d.manuales || 0), 0);

  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [fileVersion, setFileVersion] = useState('submission');
  const [editedCode, setEditedCode] = useState('');
  const [calificacionManual, setCalificacionManual] = useState('');
  // Error al guardar la nota (fuera de rango o falla del servidor): se muestra
  // debajo del campo y se queda en modo edición para corregirla
  const [errorNota, setErrorNota] = useState('');
  const [editingGrade, setEditingGrade] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [useCustomInput, setUseCustomInput] = useState(false);
  const [currentReferenceFile, setCurrentReferenceFile] = useState('');

  // Inicializar estado de UI una vez que se cargan los datos del intento
  useEffect(() => {
    if (!attempt) return;

    // 🔒 IMPORTANTE: Cargar por defecto el archivo main en versión manual
    // Este es el archivo que se usó para la corrección automática
    const mainFileName = getMainFileName(lenguajeProgramacion);
    // Con varias partes de programación, el main de la primera parte
    const primeraParte = partesProgramacion[0];
    const buscarMain = (files) => {
      const deLaPrimeraParte = files.findIndex(f => f.filename === mainFileName && f.partId === primeraParte?.id);
      return deLaPrimeraParte !== -1 ? deLaPrimeraParte : files.findIndex(f => f.filename === mainFileName);
    };

    // Intentar encontrar el archivo main en versión manual
    let targetVersion = 'manual';
    let targetIndex = buscarMain(attempt.manualFiles);

    // Si no existe en manual, buscar en submission
    if (targetIndex === -1 && attempt.submissionFiles.length > 0) {
      targetVersion = 'submission';
      targetIndex = buscarMain(attempt.submissionFiles);
    }

    // Si aún no se encuentra, usar el primer archivo disponible
    if (targetIndex === -1) {
      targetVersion = attempt.manualFiles.length > 0 ? 'manual' : 'submission';
      targetIndex = 0;
    }

    // Configurar el estado inicial
    setFileVersion(targetVersion);
    setSelectedFileIndex(targetIndex);

    const files = targetVersion === 'manual' ? attempt.manualFiles : attempt.submissionFiles;
    if (files && files.length > 0 && files[targetIndex]) {
      setEditedCode(files[targetIndex].content || '');
    }

    // Pre-llenar calificación manual si ya existe
    if (attempt.calificacionManual !== null) {
      setCalificacionManual(attempt.calificacionManual.toString());
      setEditingGrade(false);
    } else {
      // Sin nota manual: el campo arranca vacío (no con la del alumno anterior)
      setCalificacionManual('');
      setEditingGrade(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  // Preseleccionar el primer archivo de referencia cuando se cargan
  useEffect(() => {
    if (referenceFiles && referenceFiles.length > 0) {
      setCurrentReferenceFile(referenceFiles[0].filename);
    }
  }, [referenceFiles]);

  const handleUseAutomaticGrade = () => {
    if (attempt && attempt.puntaje !== null) {
      setCalificacionManual(attempt.puntaje.toFixed(1));
    }
  };

  const getCurrentFiles = () => {
    if (!attempt) return [];
    return fileVersion === 'submission' ? attempt.submissionFiles : attempt.manualFiles;
  };

  const handleFileChange = (index) => {
    setSelectedFileIndex(index);
    const files = getCurrentFiles();
    if (files[index]) {
      setEditedCode(files[index].content || '');
    }
    setExecutionResult(null);
  };

  const handleVersionChange = (newVersion) => {
    setFileVersion(newVersion);
    const newFiles = newVersion === 'submission' ? attempt.submissionFiles : attempt.manualFiles;
    
    // Intentar mantener el mismo archivo o seleccionar el primero
    const currentFile = getCurrentFiles()[selectedFileIndex];
    const sameFileIndex = newFiles.findIndex(f => f.filename === currentFile?.filename && f.partId === currentFile?.partId);
    const newIndex = sameFileIndex !== -1 ? sameFileIndex : 0;
    
    setSelectedFileIndex(newIndex);
    if (newFiles[newIndex]) {
      setEditedCode(newFiles[newIndex].content || '');
    }
    setExecutionResult(null);
  };

  const handleExecute = async () => {
    if (!attempt || !attempt.exam.partes?.some(p => p.tipo === 'programming')) return;

    const currentFiles = getCurrentFiles();
    const mainFile = currentFiles[selectedFileIndex];

    if (!mainFile) {
      setExecutionResult({
        error: 'No hay archivo seleccionado para ejecutar'
      });
      return;
    }

    // Los casos de prueba viven en la parte de programación del archivo, no en el examen.
    const parte = parteDelArchivo(mainFile) || partesProgramacion[0];
    await executeCode({
      code: editedCode,
      language: parte?.lenguajeProgramacion || lenguajeProgramacion,
      filename: mainFile.filename,
      useCustomInput,
      customInput,
      testCases: parte?.testCases,
    });
  };

  const handleSaveGrade = async () => {
    if (!calificacionManual || calificacionManual === '') {
      return;
    }

    const grade = parseFloat(calificacionManual);
    if (isNaN(grade) || grade < 0 || grade > 100) {
      setErrorNota('La nota tiene que ser un número entre 0 y 100.');
      return;
    }

    setErrorNota('');
    const success = await saveGrade(grade);
    if (success) {
      setEditingGrade(false);
      if (onSave) onSave();
    } else {
      setErrorNota('No se pudo guardar la calificación. Revisá la conexión y volvé a intentarlo.');
    }
  };

  if (loading) {
    return (
      <div style={styles.page}>
        <div className="loading-container">
          <div className="modern-spinner"></div>
          <p>Cargando intento...</p>
        </div>
      </div>
    );
  }

  if (!attempt) {
    return (
      <div style={styles.page}>
        <div className="modern-card-body text-center">
          <h4>Error al cargar el intento</h4>
          <button className="modern-btn modern-btn-secondary mt-3" onClick={onBack}>
            Volver a la lista
          </button>
        </div>
      </div>
    );
  }

  const currentFiles = getCurrentFiles();
  const currentFile = currentFiles[selectedFileIndex];
  const extensionesTiempo = attempt.extensionesTiempo || [];
  const minutosExtraAcumulados = extensionesTiempo.reduce((total, extension) => total + extension.minutos, 0);

  return (
    <div style={styles.page}>
      {attempt.sebAlertas?.length > 0 && (
        <div className="alert alert-warning mb-3" role="status">
          <div className="fw-bold">
            <i className="fas fa-exclamation-triangle me-2"></i>
            {textoAlertasSEB(attempt.sebAlertas)}
          </div>
          <div className="small mt-1">
            Safe Exam Browser dificulta hacer trampa pero no la impide: revisá este intento antes de corregirlo.
          </div>
        </div>
      )}
      {extensionesTiempo.length > 0 && (
        <div className="alert alert-info mb-3" role="status">
          <div className="fw-bold">
            <i className="fas fa-clock me-2"></i>
            Tiempo adicional: +{minutosExtraAcumulados} min
          </div>
          <ul className="mb-0 mt-2 ps-3">
            {extensionesTiempo.map(extension => (
              <li key={extension.id}>
                {extension.attemptId === null ? 'Para toda la ventana' : 'Individual'}
                {' · +'}{extension.minutos} min
                {extension.motivo ? ` · ${extension.motivo}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

          {/* Partes del examen, en el orden en que fueron creadas */}
          {partesOrdenadas.map((selectedParte) => (
          <div className="mb-3" key={selectedParte.id}>
            {selectedParte.tipo === 'programming' ? (
            <>
              {partesOrdenadas.length > 1 && (
                <h5 className="mb-3">
                  <i className="fas fa-code me-2"></i>
                  Parte {selectedParte.orden}
                </h5>
              )}
              {/* Enunciado */}
              <div className="modern-card mb-3">
                <div className="modern-card-header">
                  <h5 className="modern-card-title mb-0">
                    <i className="fas fa-puzzle-piece me-2"></i>
                    Enunciado del Problema
                  </h5>
                </div>
                <div className="modern-card-body">
                  <pre style={{
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'system-ui, -apple-system, sans-serif',
                    fontSize: '0.95rem',
                    lineHeight: '1.6',
                    margin: 0,
                    padding: '1rem',
                    backgroundColor: '#f8f9fa',
                    borderRadius: '0.5rem',
                    border: '1px solid #dee2e6'
                  }}>
                    {selectedParte.enunciadoProgramacion || enunciadoProgramacion || (selectedParte.enunciadoUrl ? 'El enunciado de esta parte es un archivo adjunto (ver abajo).' : 'No hay enunciado definido')}
                  </pre>
                  {selectedParte.enunciadoUrl && (
                    <div className="mt-3">
                      <a
                        href={selectedParte.enunciadoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="modern-btn modern-btn-secondary modern-btn-sm"
                      >
                        <i className="fas fa-file-pdf me-2"></i>
                        {selectedParte.enunciadoArchivoNombre || 'Ver enunciado'}
                      </a>
                    </div>
                  )}
                </div>
              </div>

              {/* Layout de dos columnas: Solución del Alumno vs Solución de Referencia */}
              <div className="row mb-3">
                {/* Columna izquierda: Solución del Alumno */}
                <div className={referenceFiles.length > 0 ? "col-lg-6 mb-3" : "col-12 mb-3"}>
                  <div className="modern-card h-100">
                    <div className="modern-card-header">
                      <h5 className="modern-card-title mb-0">
                        <i className="fas fa-user me-2"></i>
                        Código del Alumno
                      </h5>
                      <small className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 'normal', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                        <i className="fas fa-info-circle me-1"></i>
                        Editable temporalmente, sin modificar el original
                      </small>
                    </div>
                    <div className="modern-card-body">
                      {/* Selector de versión de archivos */}
                      {(attempt.manualFiles.length > 0 || attempt.submissionFiles.length > 0) && (
                        <div className="mb-3">
                          <label className="form-label fw-bold">
                            <i className="fas fa-code-branch me-2"></i>
                            Versión:
                          </label>
                          <div className="btn-group w-100" role="group">
                            <button
                              type="button"
                              className={`btn btn-sm ${fileVersion === 'manual' ? 'btn-primary' : 'btn-outline-secondary'}`}
                              onClick={() => handleVersionChange('manual')}
                            >
                              <i className="fas fa-save me-2"></i>
                              Guardados
                              {attempt.manualFiles.length > 0 && (
                                <span className="badge bg-light text-dark ms-2">{attempt.manualFiles.length}</span>
                              )}
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${fileVersion === 'submission' ? 'btn-primary' : 'btn-outline-secondary'}`}
                              onClick={() => handleVersionChange('submission')}
                            >
                              <i className="fas fa-paper-plane me-2"></i>
                              Entrega Final
                              {attempt.submissionFiles.length > 0 && (
                                <span className="badge bg-light text-dark ms-2">{attempt.submissionFiles.length}</span>
                              )}
                            </button>
                          </div>
                          <div className="form-text">
                            {fileVersion === 'submission' 
                              ? 'Archivos enviados al finalizar el examen'
                              : 'Archivos guardados durante el examen (Ctrl+S)'
                            }
                          </div>
                        </div>
                      )}

                      {/* Selector de archivos */}
                      {currentFiles.length > 0 && (
                        <div className="mb-3">
                          <label className="form-label fw-bold">
                            <i className="fas fa-file-code me-2"></i>
                            Archivo:
                          </label>
                          <select 
                            className="form-select"
                            value={selectedFileIndex}
                            onChange={(e) => handleFileChange(parseInt(e.target.value))}
                          >
                            {currentFiles.map((file, index) => (
                              <option key={index} value={index}>
                                {nombreArchivo(file)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Editor de código */}
                      {currentFile && (
                        <div>
                          <div style={{ height: '500px', border: '1px solid #444', borderRadius: '0.375rem', overflow: 'hidden' }}>
                            <Editor
                              height="100%"
                              language={lenguajeProgramacion}
                              theme="vs-dark"
                              value={editedCode}
                              onChange={(value) => setEditedCode(value || '')}
                              options={{
                                selectOnLineNumbers: true,
                                roundedSelection: false,
                                readOnly: false,
                                cursorStyle: 'line',
                                automaticLayout: true,
                                scrollBeyondLastLine: false,
                                minimap: { enabled: true },
                                fontSize: 14,
                                lineNumbers: 'on',
                                wordWrap: 'on',
                                tabSize: lenguajeProgramacion === 'python' ? 4 : 2
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Columna derecha: Solución de Referencia */}
                {referenceFiles.length > 0 && (
                  <div className="col-lg-6 mb-3">
                    {loadingReferenceFiles ? (
                      <div className="modern-card h-100">
                        <div className="modern-card-body text-center d-flex align-items-center justify-content-center" style={{ minHeight: '400px' }}>
                          <div>
                            <div className="spinner-border text-primary" role="status">
                              <span className="visually-hidden">Cargando solución de referencia...</span>
                            </div>
                            <p className="mt-2 mb-0 text-muted">Cargando solución de referencia...</p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="modern-card h-100">
                        <div className="modern-card-header">
                          <h5 className="modern-card-title mb-0">
                            <i className="fas fa-check-double me-2"></i>
                            Solución de Referencia
                          </h5>
                          <small className="text-muted" style={{ fontSize: '0.8rem', fontWeight: 'normal', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                            <i className="fas fa-info-circle me-1"></i>
                            Solución guardada al crear el examen
                          </small>
                        </div>
                        <div className="modern-card-body">
                          {/* Versión (solo para alinear visualmente) */}
                          <div className="mb-3">
                            <label className="form-label fw-bold">
                              <i className="fas fa-code-branch me-2"></i>
                              Versión:
                            </label>
                            <div className="btn-group w-100" role="group">
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                disabled
                              >
                                <i className="fas fa-check-circle me-2"></i>
                                Guardados
                              </button>
                            </div>
                            <div className="form-text">
                              Archivos de referencia del profesor
                            </div>
                          </div>

                          {/* Selector de archivos */}
                          <div className="mb-3">
                            <label className="form-label fw-bold">
                              <i className="fas fa-file-code me-2"></i>
                              Archivo:
                            </label>
                            <select 
                              className="form-select"
                              value={currentReferenceFile}
                              onChange={(e) => setCurrentReferenceFile(e.target.value)}
                            >
                              {referenceFiles.map((file) => (
                                <option key={file.filename} value={file.filename}>
                                  {file.filename}
                                </option>
                              ))}
                            </select>
                          </div>
                          
                          {/* Contenido del archivo actual */}
                          <div style={{ height: '500px', border: '1px solid #444', borderRadius: '0.375rem', overflow: 'hidden' }}>
                            <Editor
                              height="100%"
                              language={lenguajeProgramacion}
                              theme="vs-dark"
                              value={referenceFiles.find(f => f.filename === currentReferenceFile)?.content || ''}
                              options={{
                                selectOnLineNumbers: true,
                                roundedSelection: false,
                                readOnly: true,
                                cursorStyle: 'line',
                                automaticLayout: true,
                                scrollBeyondLastLine: false,
                                minimap: { enabled: true },
                                fontSize: 14,
                                lineNumbers: 'on',
                                wordWrap: 'on',
                                tabSize: lenguajeProgramacion === 'python' ? 4 : 2
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Opciones de ejecución */}
              <div className="mb-3">
                <div className="form-check">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id="useCustomInput"
                    checked={useCustomInput}
                    onChange={(e) => setUseCustomInput(e.target.checked)}
                  />
                  <label className="form-check-label" htmlFor="useCustomInput">
                    Usar entrada personalizada (en lugar de test cases)
                  </label>
                </div>
                {useCustomInput && (
                  <div className="mt-2">
                    <label className="form-label">Input personalizado:</label>
                    <textarea
                      className="form-control"
                      rows="3"
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder="Ingresa el input que recibirá el programa..."
                    />
                  </div>
                )}
              </div>

              {/* Botón de ejecución */}
              <div className="mb-3">
                <button
                  className="modern-btn modern-btn-primary w-100"
                  onClick={handleExecute}
                  disabled={executing || !currentFile}
                >
                  {executing ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2"></span>
                      Ejecutando...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-play me-2"></i>
                      Ejecutar Código del Alumno
                    </>
                  )}
                </button>
              </div>

              {/* Resultado de ejecución */}
              {executionResult && (
                <div className="modern-card mb-3">
                  <div className="modern-card-header">
                    <h5 className="modern-card-title mb-0">
                      <i className="fas fa-terminal me-2"></i>
                      Resultado de Ejecución
                    </h5>
                  </div>
                  <div className="modern-card-body">
                    {executionResult.error ? (
                      <div style={{
                        background: 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)',
                        border: '2px solid #dc2626',
                        borderRadius: '12px',
                        padding: '20px',
                        marginBottom: 0
                      }}>
                        <div className="d-flex align-items-start">
                          <div style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '50%',
                            background: '#dc2626',
                            color: 'white',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '1.5rem',
                            flexShrink: 0,
                            marginRight: '16px'
                          }}>
                            <i className="fas fa-exclamation-circle"></i>
                          </div>
                          <div style={{ flex: 1 }}>
                            <h5 style={{ color: '#991b1b', marginBottom: '8px', fontWeight: 'bold' }}>
                              Error de Ejecución
                            </h5>
                            <pre style={{
                              backgroundColor: 'rgba(255, 255, 255, 0.8)',
                              padding: '12px',
                              borderRadius: '8px',
                              border: '1px solid #fca5a5',
                              marginBottom: 0,
                              fontSize: '13px',
                              color: '#7f1d1d',
                              whiteSpace: 'pre-wrap',
                              wordWrap: 'break-word'
                            }}>
                              {executionResult.error}
                            </pre>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        {executionResult.score !== undefined && (
                          <div style={{
                            background: executionResult.score === 100 
                              ? 'linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%)'
                              : executionResult.score >= 50
                              ? 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)'
                              : 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)',
                            border: `2px solid ${
                              executionResult.score === 100 ? '#10b981' 
                              : executionResult.score >= 50 ? '#f59e0b' 
                              : '#ef4444'
                            }`,
                            borderRadius: '10px',
                            padding: '16px',
                            marginBottom: '20px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '16px'
                          }}>
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              width: '48px',
                              height: '48px',
                              borderRadius: '50%',
                              background: executionResult.score === 100 ? '#10b981' 
                                : executionResult.score >= 50 ? '#f59e0b' 
                                : '#ef4444',
                              color: 'white',
                              fontSize: '1.5rem',
                              flexShrink: 0,
                              boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
                            }}>
                              <i className={`fas ${
                                executionResult.score === 100 ? 'fa-check' 
                                : executionResult.score >= 50 ? 'fa-minus' 
                                : 'fa-times'
                              }`}></i>
                            </div>
                            <div style={{ flex: 1 }}>
                              <h4 style={{
                                color: executionResult.score === 100 ? '#065f46' 
                                  : executionResult.score >= 50 ? '#92400e' 
                                  : '#991b1b',
                                fontSize: '1.8rem',
                                fontWeight: 'bold',
                                margin: 0,
                                marginBottom: '4px'
                              }}>
                                {executionResult.score.toFixed(1)}%
                              </h4>
                              <div style={{
                                fontSize: '0.9rem',
                                color: executionResult.score === 100 ? '#047857' 
                                  : executionResult.score >= 50 ? '#b45309' 
                                  : '#b91c1c',
                                fontWeight: '600'
                              }}>
                                {executionResult.passedTests} de {executionResult.totalTests} tests pasados
                              </div>
                            </div>
                          </div>
                        )}

                        {executionResult.testResults && executionResult.testResults.length > 0 && (
                          <div>
                            <h6 style={{ 
                              marginBottom: '16px', 
                              color: '#374151', 
                              fontWeight: '600',
                              fontSize: '1.1rem',
                              display: 'flex',
                              alignItems: 'center'
                            }}>
                              <i className="fas fa-list-check me-2" style={{ color: '#1E2955' }}></i>
                              Resultados por Test:
                            </h6>
                            <div style={{ display: 'grid', gap: '12px' }}>
                              {executionResult.testResults.map((test, idx) => (
                                <div key={idx} style={{
                                  background: test.passed 
                                    ? 'linear-gradient(to right, #f0fdf4 0%, #dcfce7 100%)'
                                    : 'linear-gradient(to right, #fef2f2 0%, #fee2e2 100%)',
                                  border: `2px solid ${test.passed ? '#22c55e' : '#ef4444'}`,
                                  borderRadius: '10px',
                                  padding: '16px',
                                  transition: 'transform 0.2s, box-shadow 0.2s'
                                }}>
                                  <div className="d-flex justify-content-between align-items-center mb-2">
                                    <div className="d-flex align-items-center">
                                      <div style={{
                                        width: '32px',
                                        height: '32px',
                                        borderRadius: '50%',
                                        background: test.passed ? '#22c55e' : '#ef4444',
                                        color: 'white',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        marginRight: '12px',
                                        fontWeight: 'bold',
                                        fontSize: '0.9rem'
                                      }}>
                                        {test.passed ? '✓' : '✗'}
                                      </div>
                                      <strong style={{ 
                                        fontSize: '1rem',
                                        color: test.passed ? '#166534' : '#991b1b'
                                      }}>
                                        Test {idx + 1}
                                        {test.description && `: ${test.description}`}
                                      </strong>
                                    </div>
                                    <span style={{
                                      padding: '4px 12px',
                                      borderRadius: '20px',
                                      fontSize: '0.85rem',
                                      fontWeight: '600',
                                      background: test.passed ? '#22c55e' : '#ef4444',
                                      color: 'white'
                                    }}>
                                      {test.passed ? 'Pasado' : 'Fallido'}
                                    </span>
                                  </div>
                                  
                                  <div style={{ marginTop: '12px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                    {test.input && (
                                      <div style={{
                                        background: 'rgba(255, 255, 255, 0.7)',
                                        padding: '10px',
                                        borderRadius: '6px',
                                        border: '1px solid rgba(0,0,0,0.1)',
                                        flex: '1 1 calc(33.333% - 8px)',
                                        minWidth: '200px'
                                      }}>
                                        <div style={{ 
                                          fontSize: '0.75rem', 
                                          color: '#6b7280', 
                                          fontWeight: '600',
                                          marginBottom: '4px',
                                          textTransform: 'uppercase',
                                          letterSpacing: '0.5px'
                                        }}>
                                          📥 Input
                                        </div>
                                        <pre style={{
                                          margin: 0,
                                          fontSize: '0.85rem',
                                          color: '#374151',
                                          whiteSpace: 'pre-wrap',
                                          wordWrap: 'break-word',
                                          fontFamily: 'Consolas, Monaco, monospace'
                                        }}>
                                          {test.input}
                                        </pre>
                                      </div>
                                    )}
                                    
                                    {test.expectedOutput && (
                                      <div style={{
                                        background: 'rgba(255, 255, 255, 0.7)',
                                        padding: '10px',
                                        borderRadius: '6px',
                                        border: '1px solid rgba(0,0,0,0.1)',
                                        flex: '1 1 calc(33.333% - 8px)',
                                        minWidth: '200px'
                                      }}>
                                        <div style={{ 
                                          fontSize: '0.75rem', 
                                          color: '#22c55e', 
                                          fontWeight: '600',
                                          marginBottom: '4px',
                                          textTransform: 'uppercase',
                                          letterSpacing: '0.5px'
                                        }}>
                                          ✓ Esperado
                                        </div>
                                        <pre style={{
                                          margin: 0,
                                          fontSize: '0.85rem',
                                          color: '#166534',
                                          whiteSpace: 'pre-wrap',
                                          wordWrap: 'break-word',
                                          fontFamily: 'Consolas, Monaco, monospace'
                                        }}>
                                          {test.expectedOutput}
                                        </pre>
                                      </div>
                                    )}
                                    
                                    {test.actualOutput && (
                                      <div style={{
                                        background: 'rgba(255, 255, 255, 0.7)',
                                        padding: '10px',
                                        borderRadius: '6px',
                                        border: `1px solid ${test.passed ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                                        flex: '1 1 calc(33.333% - 8px)',
                                        minWidth: '200px'
                                      }}>
                                        <div style={{ 
                                          fontSize: '0.75rem', 
                                          color: test.passed ? '#22c55e' : '#ef4444', 
                                          fontWeight: '600',
                                          marginBottom: '4px',
                                          textTransform: 'uppercase',
                                          letterSpacing: '0.5px'
                                        }}>
                                          📤 Obtenido
                                        </div>
                                        <pre style={{
                                          margin: 0,
                                          fontSize: '0.85rem',
                                          color: test.passed ? '#166534' : '#991b1b',
                                          whiteSpace: 'pre-wrap',
                                          wordWrap: 'break-word',
                                          fontFamily: 'Consolas, Monaco, monospace'
                                        }}>
                                          {test.actualOutput}
                                        </pre>
                                      </div>
                                    )}
                                    
                                    {test.error && (
                                      <div style={{
                                        background: 'rgba(254, 226, 226, 0.8)',
                                        padding: '10px',
                                        borderRadius: '6px',
                                        border: '1px solid #fca5a5',
                                        flex: '1 1 100%'
                                      }}>
                                        <div style={{ 
                                          fontSize: '0.75rem', 
                                          color: '#dc2626', 
                                          fontWeight: '600',
                                          marginBottom: '4px',
                                          textTransform: 'uppercase',
                                          letterSpacing: '0.5px'
                                        }}>
                                          ⚠️ Error
                                        </div>
                                        <pre style={{
                                          margin: 0,
                                          fontSize: '0.85rem',
                                          color: '#991b1b',
                                          whiteSpace: 'pre-wrap',
                                          wordWrap: 'break-word',
                                          fontFamily: 'Consolas, Monaco, monospace'
                                        }}>
                                          {test.error}
                                        </pre>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {executionResult.output && !executionResult.testResults && (
                          <div>
                            <h6 style={{ 
                              marginBottom: '12px', 
                              color: '#374151', 
                              fontWeight: '600',
                              fontSize: '1.1rem',
                              display: 'flex',
                              alignItems: 'center'
                            }}>
                              <i className="fas fa-terminal me-2" style={{ color: '#1E2955' }}></i>
                              Salida del Programa:
                            </h6>
                            <div style={{
                              background: 'linear-gradient(135deg, #1e1e1e 0%, #2d2d2d 100%)',
                              padding: '16px',
                              borderRadius: '10px',
                              border: '2px solid #444',
                              boxShadow: '0 4px 8px rgba(0,0,0,0.2)'
                            }}>
                              <pre style={{
                                color: '#d4d4d4',
                                margin: 0,
                                fontSize: '0.9rem',
                                whiteSpace: 'pre-wrap',
                                wordWrap: 'break-word',
                                fontFamily: 'Consolas, Monaco, "Courier New", monospace',
                                lineHeight: '1.5'
                              }}>
                                {executionResult.output}
                              </pre>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
            ) : (
            <>
                {partesOrdenadas.length > 1 && (
                  <h5 className="mb-3">
                    <i className="fas fa-question-circle me-2"></i>
                    Parte {selectedParte.orden}
                  </h5>
                )}
                {(selectedParte.preguntas || [])
                  .map((pregunta, idx) => {
                    const { respuestaEstudiante, sinResponder, esManual, esCorrecta } = evaluarPregunta(pregunta);

                    return (
                      <div key={pregunta.id} className="mb-3 p-3 border rounded bg-white">
                        <div className="d-flex justify-content-between align-items-start mb-2">
                          <h6 className="mb-1">Pregunta {idx + 1}</h6>
                          {esManual ? (
                            <span className="badge bg-secondary">
                              <i className="fas fa-user-check me-1"></i>
                              Corrección manual
                            </span>
                          ) : sinResponder ? (
                            <span className="badge bg-secondary">Sin responder</span>
                          ) : (
                            <span className={`badge ${esCorrecta ? 'bg-success' : 'bg-danger'}`}>
                              {esCorrecta ? '✓ Correcta' : '✗ Incorrecta'}
                            </span>
                          )}
                        </div>
                        <p className="mb-2">{pregunta.texto}</p>
                        {pregunta.imagenUrl && (
                          <div className="mb-3">
                            <img
                              src={pregunta.imagenUrl}
                              alt={`Imagen de la pregunta ${idx + 1}`}
                              style={{ maxWidth: '100%', maxHeight: '300px', borderRadius: '0.5rem', border: '1px solid #dee2e6' }}
                            />
                          </div>
                        )}

                        {pregunta.tipo === 'short_answer' && (
                          <div className="ms-3">
                            <div className="mb-1"><strong>Respuesta del alumno:</strong> {sinResponder ? <span className="text-muted">—</span> : respuestaEstudiante}</div>
                            <small className="text-muted">Aceptadas: {(pregunta.opciones || []).join(', ')}</small>
                          </div>
                        )}

                        {pregunta.tipo === 'numeric' && (
                          <div className="ms-3">
                            <div className="mb-1"><strong>Respuesta del alumno:</strong> {sinResponder ? <span className="text-muted">—</span> : respuestaEstudiante}</div>
                            <small className="text-muted">Correcto: {pregunta.opciones?.[0]} ± {pregunta.opciones?.[1] || 0}</small>
                          </div>
                        )}

                        {pregunta.tipo === 'essay' && (
                          <div className="ms-3">
                            <div className="p-2 bg-light rounded" style={{ whiteSpace: 'pre-wrap' }}>
                              {sinResponder ? <span className="text-muted">Sin responder</span> : respuestaEstudiante}
                            </div>
                          </div>
                        )}

                        {pregunta.tipo === 'file_upload' && (
                          <div className="ms-3">
                            {sinResponder ? (
                              <span className="text-muted">Sin adjuntar</span>
                            ) : urlArchivoCloudinary(respuestaEstudiante) ? (
                              <a href={urlArchivoCloudinary(respuestaEstudiante)} target="_blank" rel="noreferrer">
                                <i className="fas fa-paperclip me-1"></i>
                                Ver archivo adjuntado
                              </a>
                            ) : (
                              <span className="text-muted">
                                No es un archivo subido a la plataforma: {String(respuestaEstudiante)}
                              </span>
                            )}
                          </div>
                        )}

                        {['multiple_choice', 'true_false'].includes(pregunta.tipo) && Array.isArray(pregunta.opciones) && (
                          <div className="ms-3">
                            {pregunta.opciones.map((opcion, opIdx) => (
                              <div
                                key={opIdx}
                                className={`p-2 mb-1 rounded ${
                                  opIdx === pregunta.correcta
                                    ? 'bg-success bg-opacity-10 border border-success'
                                    : opIdx === respuestaEstudiante
                                    ? 'bg-danger bg-opacity-10 border border-danger'
                                    : 'bg-light'
                                }`}
                              >
                                {opIdx === pregunta.correcta && <i className="fas fa-check-circle text-success me-2"></i>}
                                {opIdx === respuestaEstudiante && opIdx !== pregunta.correcta && <i className="fas fa-times-circle text-danger me-2"></i>}
                                {opcion}
                                <OptionImage url={pregunta.imagenesOpciones?.[opIdx]} maxHeight={120} />
                              </div>
                            ))}
                          </div>
                        )}

                        {pregunta.tipo === 'multiple_response' && Array.isArray(pregunta.opciones) && (
                          <div className="ms-3">
                            {pregunta.opciones.map((opcion, opIdx) => {
                              const esperada = Array.isArray(pregunta.correctas) && pregunta.correctas.includes(opIdx);
                              const marcada = Array.isArray(respuestaEstudiante) && respuestaEstudiante.includes(opIdx);
                              return (
                                <div
                                  key={opIdx}
                                  className={`p-2 mb-1 rounded ${
                                    esperada
                                      ? 'bg-success bg-opacity-10 border border-success'
                                      : marcada
                                      ? 'bg-danger bg-opacity-10 border border-danger'
                                      : 'bg-light'
                                  }`}
                                >
                                  {esperada && <i className="fas fa-check-circle text-success me-2"></i>}
                                  {marcada && !esperada && <i className="fas fa-times-circle text-danger me-2"></i>}
                                  {opcion}
                                  <OptionImage url={pregunta.imagenesOpciones?.[opIdx]} maxHeight={120} />
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {['fill_in_blank', 'matching'].includes(pregunta.tipo) && (
                          <div className="ms-3">
                            <small className="text-muted">
                              {sinResponder ? 'Sin responder' : 'Respondida — ver detalle completo en resultados del alumno'}
                            </small>
                          </div>
                        )}
                      </div>
                    );
                  })}
            </>
            )}
          </div>
          ))}

          {/* Calificación final, al terminar de revisar todo el examen */}
          <div className="modern-card mb-3">
            <div className="modern-card-header">
              <h5 className="modern-card-title mb-0">
                <i className="fas fa-flag-checkered me-2"></i>
                Calificación Final
              </h5>
            </div>
            <div className="modern-card-body">
              {desglosePartes.length > 0 && attempt.puntaje !== null && (
                <div className="mb-4">
                  <small className="text-muted d-block mb-2">
                    <i className="fas fa-list-ol me-1"></i>Desglose de la nota automática por parte
                  </small>
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead>
                        <tr>
                          <th>Parte</th>
                          <th>Resultado</th>
                          <th className="text-end">Nota</th>
                        </tr>
                      </thead>
                      <tbody>
                        {desglosePartes.map(({ parte, icono, detalle, porcentaje }) => (
                          <tr key={parte.id}>
                            <td>
                              <i className={`fas ${icono} me-2 text-muted`}></i>
                              Parte {parte.orden} · {parte.tipo === 'programming' ? 'Programación' : 'Preguntas'}
                            </td>
                            <td className="text-muted">{detalle}</td>
                            <td className="text-end fw-bold">{porcentaje === null ? '—' : `${porcentaje.toFixed(1)}%`}</td>
                          </tr>
                        ))}
                      </tbody>
                      {desglosePartes.length > 1 && (
                        <tfoot>
                          <tr>
                            <td colSpan={2} className="text-muted">
                              {preguntasManuales > 0
                                ? `Promedio de las partes (nota automática, sin las ${preguntasManuales} preguntas de corrección manual)`
                                : 'Promedio de las partes (nota automática)'}
                            </td>
                            <td className="text-end fw-bold" style={{ color: 'var(--primary-color)' }}>{attempt.puntaje.toFixed(1)}%</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              )}
              <div className="row align-items-center">
                {attempt.puntaje !== null && (
                  <div className="col-md-4 mb-3 mb-md-0 text-center text-md-start">
                    <small className="text-muted d-block">
                      <i className="fas fa-robot me-1"></i>Puntaje automático
                    </small>
                    <span style={{ fontWeight: 'bold', fontSize: '1.5rem', color: 'var(--primary-color)' }}>
                      {attempt.puntaje.toFixed(1)}%
                    </span>
                  </div>
                )}
                <div className={attempt.puntaje !== null ? "col-md-8" : "col-12"}>
                  {!editingGrade ? (
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                      {calificacionManual !== '' ? (
                        <span style={{ fontWeight: 'bold', fontSize: '1.8rem', color: 'var(--primary-color)' }}>
                          <i className="fas fa-check-circle me-2"></i>{Number(calificacionManual).toFixed(1)}%
                        </span>
                      ) : (
                        <span style={{ fontWeight: 600, fontSize: '1.2rem', color: 'var(--primary-color)' }}>
                          <i className="fas fa-exclamation-triangle me-2"></i>Pendiente de corrección
                        </span>
                      )}
                      <button
                        type="button"
                        className="modern-btn modern-btn-secondary modern-btn-sm"
                        onClick={() => setEditingGrade(true)}
                      >
                        <i className="fas fa-pencil-alt me-2"></i>
                        Editar
                      </button>
                    </div>
                  ) : (
                    <div className="d-flex align-items-center flex-wrap gap-2">
                      <input
                        type="number"
                        className="form-control fw-bold"
                        style={{ maxWidth: '140px' }}
                        step="0.1"
                        value={calificacionManual}
                        onChange={(e) => {
                          setCalificacionManual(e.target.value);
                          setErrorNota('');
                        }}
                        placeholder="Nota manual"
                        disabled={saving}
                      />
                      {attempt.puntaje !== null && preguntasManuales === 0 && (
                        <button
                          type="button"
                          className="modern-btn modern-btn-secondary modern-btn-sm"
                          onClick={handleUseAutomaticGrade}
                          title="Usar la nota automática como calificación manual"
                        >
                          <i className="fas fa-robot me-2"></i>
                          Usar automática ({attempt.puntaje.toFixed(1)}%)
                        </button>
                      )}
                      <button
                        type="button"
                        className="modern-btn modern-btn-primary modern-btn-sm"
                        onClick={handleSaveGrade}
                        disabled={saving || !calificacionManual}
                      >
                        {saving ? (
                          <>
                            <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                            Guardando...
                          </>
                        ) : (
                          <>
                            <i className="fas fa-save me-2"></i>
                            Guardar Calificación
                          </>
                        )}
                      </button>
                      {preguntasManuales > 0 && (
                        <div className="text-muted small w-100">
                          <i className="fas fa-info-circle me-1"></i>
                          {preguntasManuales === 1
                            ? 'Hay 1 pregunta de corrección manual que la nota automática no cuenta: leela y poné la nota final a mano.'
                            : `Hay ${preguntasManuales} preguntas de corrección manual que la nota automática no cuenta: leelas y poné la nota final a mano.`}
                        </div>
                      )}
                      {errorNota && (
                        <div className="text-danger small w-100" role="alert">
                          <i className="fas fa-exclamation-circle me-1"></i>
                          {errorNota}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {(onPrev || onNext) && (
            <div className="modern-card mt-3">
              <div className="modern-card-body d-flex justify-content-between align-items-center flex-wrap gap-2">
                <button
                  type="button"
                  className="modern-btn modern-btn-secondary"
                  onClick={onPrev}
                  disabled={!hasPrev}
                >
                  <i className="fas fa-chevron-left me-2"></i>
                  Anterior
                </button>
                <button
                  type="button"
                  className="modern-btn modern-btn-secondary"
                  onClick={onNext}
                  disabled={!hasNext}
                >
                  Siguiente
                  <i className="fas fa-chevron-right ms-2"></i>
                </button>
              </div>
            </div>
          )}

    </div>
  );
}

const styles = {
  page: {
    width: '100%'
  }
};
