import React from 'react';
import { readSEBExamDiagnostic } from '../utils/sebExamDiagnostic';

const SEBExamDiagnostic = ({ isInSEB, diagnostic = readSEBExamDiagnostic() }) => {
  if (!isInSEB) return null;

  return (
    <div className="alert alert-warning text-start mt-3" role="status">
      <strong>Safe Exam Browser detectado</strong>
      {diagnostic ? (
        <div className="mt-2">
          <div><strong>Etapa:</strong> {diagnostic.stage}</div>
          <div><strong>Solicitud:</strong> {diagnostic.path}</div>
          <div><strong>HTTP:</strong> {diagnostic.status || 'sin respuesta'}</div>
          {diagnostic.occurredAt && <div><strong>Hora:</strong> {diagnostic.occurredAt}</div>}
          {diagnostic.requestId && <div><strong>Referencia:</strong> {diagnostic.requestId}</div>}
          <div><strong>Detalle:</strong> {diagnostic.message}</div>
        </div>
      ) : (
        <div className="mt-2">No hay un error de carga registrado en esta sesión.</div>
      )}
    </div>
  );
};

export default SEBExamDiagnostic;
