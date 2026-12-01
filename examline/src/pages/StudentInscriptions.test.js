import React from "react";
import { render, screen } from "@testing-library/react";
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

function makeInscription({ id, name, state, examType = "multiple_choice" }) {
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
      notasPublicadas: false,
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

function jsonResponse(data) {
  return Promise.resolve({
    ok: true,
    json: async () => data,
  });
}

function mockInscriptionsApi(inscriptions, getAttempt) {
  global.fetch = jest.fn(url => {
    if (url.includes("/inscriptions/mis-inscripciones")) {
      return jsonResponse(inscriptions);
    }

    const examId = Number(url.match(/\/exam-attempts\/check\/(\d+)/)?.[1]);
    return jsonResponse(getAttempt(examId));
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
