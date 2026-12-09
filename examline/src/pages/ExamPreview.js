import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getSEBPreviewExam } from "../services/api";
import { urlHttpSegura } from "../utils/urlSegura";
import ExamAttempt from "./ExamAttempt";
import ProgrammingExamView from "./ProgrammingExamView";

const ExamPreview = () => {
  const { examId, previewToken: pathPreviewToken } = useParams();
  const [exam, setExam] = useState(null);
  const [error, setError] = useState(null);
  const [partIndex, setPartIndex] = useState(0);
  const [finished, setFinished] = useState(false);

  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const previewToken = pathPreviewToken || query.get("previewToken") || fragment.get("previewToken");
  // 🔒 quitUrl viene de la URL (la puede armar cualquiera): sólo se acepta
  // http(s) (ticket #52) y del mismo origen que la app, para que un link
  // armado por otro no lleve a un sitio externo (ticket #74).
  const quitUrlParam = urlHttpSegura(query.get("quitUrl") || fragment.get("quitUrl"));
  const quitUrl = quitUrlParam && new URL(quitUrlParam).origin === window.location.origin
    ? quitUrlParam
    : null;

  useEffect(() => {
    if (!previewToken) {
      setError("Esta vista previa se abre desde el archivo de prueba de SEB que se genera en la ventana del examen.");
      return;
    }
    getSEBPreviewExam(examId, previewToken)
      .then(setExam)
      .catch(err => setError(err.message || "No se pudo cargar la vista previa"));
  }, [examId, previewToken]);

  const salirDeSEB = () => {
    if (window.SafeExamBrowser?.security?.closeApplication) {
      window.SafeExamBrowser.security.closeApplication();
    } else if (quitUrl) {
      window.location.href = quitUrl;
    } else {
      window.location.href = `${window.location.origin}/`;
    }
  };

  const avanzarParte = () => {
    if (partIndex < exam.partes.length - 1) {
      setPartIndex(index => index + 1);
    } else {
      setFinished(true);
    }
  };

  if (error) {
    return (
      <div className="container py-5">
        <div className="alert alert-warning">{error}</div>
        {/* Sin previewToken no es una vista previa abierta desde SEB: no hay de qué salir */}
        {quitUrl && previewToken && (
          <button type="button" className="modern-btn modern-btn-secondary" onClick={salirDeSEB}>
            <i className="fas fa-sign-out-alt me-2"></i>Salir de SEB
          </button>
        )}
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="container py-5">
        <div className="loading-container">
          <div className="modern-spinner"></div>
          <p>Cargando vista previa...</p>
        </div>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="container py-5">
        <div className="alert alert-warning d-flex align-items-center justify-content-between flex-wrap gap-2">
          <span>Vista de prueba: no se creó un intento ni se guardaron respuestas o código.</span>
          <button type="button" className="modern-btn modern-btn-secondary" onClick={salirDeSEB}>
            <i className="fas fa-sign-out-alt me-2"></i>Salir de SEB
          </button>
        </div>
        <div className="modern-card">
          <div className="modern-card-body text-center py-5">
            <i className="fas fa-check-circle text-success mb-3" style={{ fontSize: "3rem" }}></i>
            <h1 className="h3">Vista previa finalizada</h1>
            <p className="text-muted">El examen se mostró con las mismas pantallas que usa el alumno.</p>
            <button
              type="button"
              className="modern-btn modern-btn-primary"
              onClick={() => {
                setPartIndex(0);
                setFinished(false);
              }}
            >
              Probar de nuevo
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentPart = exam.partes[partIndex];
  return (
    <>
      <div className="container pt-3">
        <div className="alert alert-warning d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
          <span>
            <strong>Vista de prueba SEB.</strong> Usá la interfaz del alumno; las respuestas, archivos y código no se guardan.
          </span>
          <button type="button" className="modern-btn modern-btn-secondary" onClick={salirDeSEB}>
            <i className="fas fa-sign-out-alt me-2"></i>Salir de SEB
          </button>
        </div>
      </div>
      {currentPart?.tipo === "programming" ? (
        <ProgrammingExamView
          key={`preview-programming-${partIndex}`}
          previewExam={exam}
          previewPartIndex={partIndex}
          onPreviewPartComplete={avanzarParte}
        />
      ) : (
        <ExamAttempt
          key={`preview-questions-${partIndex}`}
          examId={examId}
          propExamId={examId}
          previewExam={exam}
          previewPartIndex={partIndex}
          onBack={avanzarParte}
        />
      )}
    </>
  );
};

export default ExamPreview;
