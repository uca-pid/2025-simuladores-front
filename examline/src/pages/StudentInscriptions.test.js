import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import StudentInscriptionsPage from "./StudentInscriptions";

const mockNavigate = jest.fn();
const mockShowModal = jest.fn();
const mockCloseModal = jest.fn();
const mockSetModalProcessing = jest.fn();

jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

jest.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: 2, rol: "student" },
    token: "test-student-token",
  }),
}));

jest.mock("../hooks", () => ({
  useModal: () => ({
    modal: { show: false, type: "info", title: "", message: "" },
    showModal: mockShowModal,
    closeModal: mockCloseModal,
    setModalProcessing: mockSetModalProcessing,
  }),
}));

jest.mock("../components/BackToMainButton", () => () => null);
jest.mock("../components/Modal", () => () => null);

function makeInscription({ id, name, state, examType = "multiple_choice", notasPublicadas = false }) {
  return {
    id,
    inscribedAt: "2026-11-29T00:00:00.000Z",
    examWindow: {
      id,
      examId: id,
      nombre: name,
      fechaInicio: null,
      duracion: null,
      modalidad: "remoto",
      cupoMaximo: 30,
      notas: null,
      estado: state,
      activa: true,
      sinTiempo: true,
      usaSEB: true,
      notasPublicadas,
      exam: {
        id,
        titulo: name,
        tipo: examType,
        usaSEB: true,
        profesor: { nombre: "Profesor de prueba" },
      },
    },
  };
}

function jsonResponse(data, url) {
  return Promise.resolve({
    ok: true,
    status: 200,
    url,
    json: async () => data,
  });
}

function mockInscriptionsApi(inscriptions, getAttempt) {
  global.fetch = jest.fn(url => {
    if (url.includes("/inscriptions/mis-inscripciones")) {
      return jsonResponse(inscriptions);
    }

    const examId = Number(url.match(/\/exam-attempts\/check\/(\d+)/)?.[1]);
    const attemptResponse = getAttempt(examId);
    if (attemptResponse?.ok === false) {
      return Promise.resolve(attemptResponse);
    }
    return jsonResponse(
      attemptResponse,
      `http://localhost:4000/exam-attempts/check/${examId}?windowId=${examId}`
    );
  });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("studentInscriptions_activeTab", "myInscriptions");
  mockNavigate.mockReset();
  mockShowModal.mockReset();
  mockCloseModal.mockReset();
  mockSetModalProcessing.mockReset();
});

test("shows completed SEB exams instead of offering to rend them again", async () => {
  const inscriptions = [
    makeInscription({ id: 1, name: "asdasd", state: "finalizada", examType: "programming" }),
    makeInscription({ id: 4, name: "programacion", state: "programada", examType: "programming" }),
  ];
  mockInscriptionsApi(inscriptions, examId => ({
    hasAttempt: true,
    attempt: { id: examId, estado: "finalizado" },
  }));

  render(<StudentInscriptionsPage />);

  const completedButtons = await screen.findAllByRole("button", { name: "Examen Completado" });
  expect(completedButtons).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Programar" })).toBeNull();
  expect(global.fetch).toHaveBeenCalledWith(
    expect.stringContaining("/exam-attempts/check/1?windowId=1"),
    expect.any(Object)
  );
  expect(global.fetch).toHaveBeenCalledWith(
    expect.stringContaining("/exam-attempts/check/4?windowId=4"),
    expect.any(Object)
  );
});

test("shows the published grade on a completed attempt card, without a results page", async () => {
  mockInscriptionsApi(
    [makeInscription({ id: 12, name: "resultados publicados", state: "finalizada", notasPublicadas: true })],
    () => ({ hasAttempt: true, attempt: { id: 120, estado: "finalizado", calificacionManual: 72.5 } })
  );

  render(<StudentInscriptionsPage />);

  expect(await screen.findByText("Nota: 72,5")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Ver resultados" })).toBeNull();
});

test("hides the grade while the window has not published it", async () => {
  mockInscriptionsApi(
    [makeInscription({ id: 12, name: "sin publicar", state: "finalizada", notasPublicadas: false })],
    () => ({ hasAttempt: true, attempt: { id: 120, estado: "finalizado" } })
  );

  render(<StudentInscriptionsPage />);

  expect(await screen.findByRole("button", { name: "Examen Completado" })).toBeTruthy();
  expect(screen.queryByText(/Nota:/)).toBeNull();
});

test("does not offer a sin-tiempo exam whose window is finalized", async () => {
  const inscriptions = [
    makeInscription({ id: 1, name: "ventana finalizada", state: "finalizada" }),
    makeInscription({ id: 4, name: "ventana abierta", state: "programada" }),
  ];
  mockInscriptionsApi(inscriptions, () => ({ hasAttempt: false, attempt: null }));

  render(<StudentInscriptionsPage />);

  const finalizedButton = await screen.findByRole("button", { name: "Ventana Finalizada" });
  expect(finalizedButton.disabled).toBe(true);
  expect(screen.getByRole("button", { name: "Rendir Examen" })).toBeTruthy();
});

test("fails closed and shows a retry when the attempt check returns an HTTP error", async () => {
  mockInscriptionsApi(
    [makeInscription({ id: 1, name: "examen protegido", state: "en_curso" })],
    () => ({
      ok: false,
      status: 503,
      url: "http://localhost:4000/exam-attempts/check/1?windowId=1&token=do-not-log",
    })
  );

  render(<StudentInscriptionsPage />);

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("No se pudo verificar el intento (HTTP 503).");
  expect(alert.textContent).toContain(
    "Por seguridad, no se puede abrir el examen hasta verificar el estado del intento."
  );
  expect(screen.getByRole("button", { name: "Reintentar verificación" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Rendir Examen" })).toBeNull();
  const diagnostic = JSON.parse(sessionStorage.getItem("sebExamDiagnostic"));
  expect(diagnostic).toMatchObject({
    stage: "Verificación del intento",
    path: "/exam-attempts/check/:id",
    status: 503,
    requestId: expect.stringMatching(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    ),
    message: "No se pudo verificar el estado del intento",
  });
  expect(diagnostic.occurredAt).toEqual(expect.any(String));
  expect(sessionStorage.getItem("sebExamDiagnostic")).not.toContain("do-not-log");
});

test("fails closed and records a safe diagnostic when attempt status cannot be fetched", async () => {
  global.fetch = jest.fn(url => {
    if (url.includes("/inscriptions/mis-inscripciones")) {
      return jsonResponse([makeInscription({ id: 1, name: "examen protegido", state: "en_curso" })]);
    }
    return Promise.reject(new TypeError("network failure"));
  });

  render(<StudentInscriptionsPage />);

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("No se pudo conectar con el servidor para verificar el intento.");
  expect(screen.queryByRole("button", { name: "Rendir Examen" })).toBeNull();
  const diagnostic = JSON.parse(sessionStorage.getItem("sebExamDiagnostic"));
  expect(diagnostic).toMatchObject({
    stage: "Verificación del intento",
    path: "/exam-attempts/check/:id",
    status: null,
    requestId: expect.stringMatching(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    ),
    message: "No se pudo conectar para verificar el intento",
  });
  const attemptCheckRequest = global.fetch.mock.calls
    .filter(([url]) => url.includes("/exam-attempts/check/"))
    .pop();
  expect(attemptCheckRequest[1].headers["X-Request-ID"]).toBe(diagnostic.requestId);
  expect(diagnostic.occurredAt).toEqual(expect.any(String));
});

test("fails closed when the attempt check returns an unknown attempt state", async () => {
  mockInscriptionsApi(
    [makeInscription({ id: 1, name: "examen protegido", state: "en_curso" })],
    () => ({ hasAttempt: true, attempt: { id: 1, estado: "desconocido" } })
  );

  render(<StudentInscriptionsPage />);

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("El servidor devolvió datos inválidos");
  expect(screen.queryByRole("button", { name: "Rendir Examen" })).toBeNull();
  expect(JSON.parse(sessionStorage.getItem("sebExamDiagnostic"))).toMatchObject({
    stage: "Verificación del intento",
    path: "/exam-attempts/check/:id",
    status: 200,
    message: "Respuesta inválida al verificar el intento",
  });
});

// Ticket #77: el error al cancelar una inscripción no se cierra en el acto
test("keeps the error visible when cancelling an inscription fails", async () => {
  const inscription = makeInscription({ id: 30, name: "Parcial futuro", state: "programada" });
  inscription.examWindow.sinTiempo = false;
  inscription.examWindow.fechaInicio = new Date(Date.now() + 24 * 3_600_000).toISOString();
  inscription.examWindow.duracion = 60;
  mockInscriptionsApi([inscription], () => ({ hasAttempt: false }));
  render(<StudentInscriptionsPage />);

  fireEvent.click(await screen.findByRole("button", { name: /Cancelar Inscripción/ }));
  const confirmar = mockShowModal.mock.calls.find(([type]) => type === "confirm")[3];

  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 400,
    json: async () => ({ error: "Ya no se puede cancelar esta inscripción" }),
  });
  await act(async () => { await confirmar(); });

  expect(mockShowModal).toHaveBeenLastCalledWith("error", "Error", "Ya no se puede cancelar esta inscripción");
  expect(mockCloseModal).not.toHaveBeenCalled();
});
