import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ExamAttempt from "./ExamAttempt";
import { useSEB, useMultipleChoiceAttempt } from "../hooks";

const mockNavigate = jest.fn();

jest.mock("react-router-dom", () => ({
  useParams: () => ({ examId: "1" }),
  useNavigate: () => mockNavigate,
  useSearchParams: () => [new URLSearchParams(global.location.search)],
}));

jest.mock("../hooks", () => ({
  useModal: jest.requireActual("../hooks/useModal").useModal,
  useSEB: jest.fn(),
  useMultipleChoiceAttempt: jest.fn(),
  useAttemptStatus: () => null,
  useAttemptHeartbeat: () => {},
}));

jest.mock("../services/api", () => ({ uploadAnswerFile: jest.fn() }));
jest.mock("../components/PartBreakScreen", () => () => null);
jest.mock("../components/SEBExamDiagnostic", () => () => null);
jest.mock("../components/ExamCountdown", () => () => null);
jest.mock("../components/OptionImage", () => () => null);

const tokenAlumno = `x.${btoa(JSON.stringify({ rol: "student" }))}.y`;

const intento = (overrides = {}) => ({
  exam: { id: 1, titulo: "Parcial", partes: [{ id: 1, tipo: "multiple_choice" }], currentPartIndex: 0 },
  part: {
    id: 1,
    tipo: "multiple_choice",
    preguntas: [{ id: 10, tipo: "multiple_choice", texto: "¿Cuánto es 2 + 2?", opciones: ["3", "4"] }],
  },
  attempt: { id: 5, estado: "en_progreso" },
  loading: false,
  setLoading: jest.fn(),
  error: null,
  setError: jest.fn(),
  submitting: false,
  setSubmitting: jest.fn(),
  respuestas: { 10: 1 },
  setRespuestas: jest.fn(),
  updateRespuesta: jest.fn(),
  estadoAutoguardado: null,
  randomizedOptions: {},
  randomizedMatchingAnswers: {},
  selectedMatchingConcepts: {},
  setSelectedMatchingConcepts: jest.fn(),
  finishAttempt: jest.fn().mockResolvedValue({ estado: "finalizado" }),
  continueToNextPart: jest.fn(),
  ...overrides,
});

describe("ExamAttempt", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => {});
    useSEB.mockReturnValue({ isInSEB: false, tryCloseSEB: jest.fn() });
    useMultipleChoiceAttempt.mockReturnValue(intento({ loading: true, exam: null }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("guarda el token de la URL y lo saca de la dirección (#57)", () => {
    window.history.replaceState(null, "", `/exam-attempt/1?windowId=3&token=${tokenAlumno}#preguntas`);

    render(<ExamAttempt />);

    expect(localStorage.getItem("token")).toBe(tokenAlumno);
    expect(window.location.search).toBe("?windowId=3");
    expect(window.location.pathname).toBe("/exam-attempt/1");
    expect(window.location.hash).toBe("#preguntas");
  });

  it("al finalizar en SEB sin cerrarlo vuelve a /student-exam, una ruta que existe (#56)", async () => {
    const tryCloseSEB = jest.fn().mockResolvedValue(false);
    useSEB.mockReturnValue({ isInSEB: true, tryCloseSEB });
    const estado = intento();
    useMultipleChoiceAttempt.mockReturnValue(estado);
    window.history.replaceState(null, "", "/exam-attempt/1?windowId=3");

    render(<ExamAttempt />);
    fireEvent.click(screen.getByRole("button", { name: /Finalizar Intento/ }));
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/student-exam"));
    expect(estado.finishAttempt).toHaveBeenCalled();
    expect(tryCloseSEB).toHaveBeenCalled();
  });
});
