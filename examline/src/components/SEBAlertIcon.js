// Señales de que el intento podría no venir de Safe Exam Browser real (#83).
// No bloquean al alumno: son para que el profesor lo revise.
export const textoAlertasSEB = (alertas) =>
  `Puede no haber rendido con Safe Exam Browser: ${alertas.join('. ')}`;

export default function SEBAlertIcon({ alertas }) {
  if (!alertas || alertas.length === 0) return null;
  const texto = textoAlertasSEB(alertas);

  return (
    <i
      className="fas fa-exclamation-triangle text-danger ms-1"
      title={texto}
      aria-label={texto}
      role="img"
    ></i>
  );
}
