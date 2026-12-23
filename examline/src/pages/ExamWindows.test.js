import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import ExamWindowsPage from "./ExamWindows";
import { getExams, getExamWindowsProfesor, enableNextExamPart } from "../services/api";

const mockNavigate = jest.fn();
const mockSetSearchParams = jest.fn();
const mockSearchParams = new URLSearchParams();
const mockAuth = { user: { id: 1, rol: "professor" }, token: "test-professor-token" };

jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [mockSearchParams, mockSetSearchParams],
}));

jest.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockAuth,
}));

jest.mock("../services/api", () => ({
  getExams: jest.fn(),
  getExamWindowsProfesor: jest.fn(),
  createExamWindow: jest.fn(),
  updateExamWindow: jest.fn(),
  toggleExamWindowActive: jest.fn(),
  closeExamWindow: jest.fn(),
  enableNextExamPart: jest.fn(),
  regeneratePartCode: jest.fn(),
  testSEBConfig: jest.fn(),
}));

jest.mock("react-big-calendar", () => ({
  Calendar: () => null,
  momentLocalizer: () => ({}),
}));
jest.mock("../components/BackToMainButton", () => () => null);
jest.mock("../components/WaitingStudentsPanel", () => () => null);
jest.mock("../components/TimeExtensionPanel", () => () => null);

const ventanaEnCurso = {
  id: 7,
  nombre: "Final de julio",
  examId: 1,
  exam: { id: 1, titulo: "Parcial de Python", _count: { partes: 3 } },
  codigo: "ABC123",
  estado: "en_curso",
  activa: true,
  modalidad: "presencial",
  fechaInicio: "2026-12-12T13:00:00.000Z",
  duracion: 120,
  cupoMaximo: 30,
  modoAvanceParte: "manual",
  partesHabilitadas: 1,
  inscripciones: [],
};

describe('ExamWindows al "Habilitar parte N" (#56)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getExams.mockResolvedValue([{ id: 1, titulo: "Parcial de Python" }]);
    getExamWindowsProfesor.mockResolvedValue([ventanaEnCurso]);
  });

  const abrirVentana = async () => {
    render(<ExamWindowsPage />);
    fireEvent.click(await screen.findByText("Final de julio"));
    return screen.getByRole("button", { name: /Habilitar parte 2 para todos/ });
  };

  it("pide confirmación antes de habilitar la parte", async () => {
    enableNextExamPart.mockResolvedValue({ partesHabilitadas: 2 });
    const boton = await abrirVentana();

    fireEvent.click(boton);

    expect(screen.getByText(/¿Habilitar la parte 2 para todos los alumnos de "Final de julio"\?/)).toBeTruthy();
    expect(enableNextExamPart).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Habilitar parte 2" }));

    expect(await screen.findByRole("button", { name: /Habilitar parte 3 para todos/ })).toBeTruthy();
    expect(enableNextExamPart).toHaveBeenCalledWith(7);
  });

  it("un doble clic mientras corre el pedido habilita una sola parte", async () => {
    let terminar;
    enableNextExamPart.mockReturnValue(new Promise((resolve) => { terminar = resolve; }));
    const boton = await abrirVentana();

    fireEvent.click(boton);
    fireEvent.click(screen.getByRole("button", { name: "Habilitar parte 2" }));

    fireEvent.click(boton);
    const otraConfirmacion = screen.queryByRole("button", { name: "Habilitar parte 2" });
    if (otraConfirmacion) fireEvent.click(otraConfirmacion);

    expect(boton.disabled).toBe(true);
    expect(enableNextExamPart).toHaveBeenCalledTimes(1);

    await act(async () => {
      terminar({ partesHabilitadas: 2 });
    });
  });
});

describe("ExamWindows con SEB y preguntas de archivo adjunto", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getExamWindowsProfesor.mockResolvedValue([]);
  });

  const elegirExamenConSEB = async (examen) => {
    getExams.mockResolvedValue([examen]);
    render(<ExamWindowsPage />);
    fireEvent.click(await screen.findByText("Nueva Ventana"));
    fireEvent.change(document.querySelector('select[name="examId"]'), { target: { name: "examId", value: String(examen.id) } });
    fireEvent.click(screen.getByRole("radio", { name: /Con SEB/ }));
    return screen.getByLabelText("Permitir subir archivos");
  };

  it("marca y bloquea \"Permitir subir archivos\" si el examen tiene una pregunta de archivo adjunto", async () => {
    const subirArchivos = await elegirExamenConSEB({
      id: 2,
      titulo: "Parcial con entrega",
      partes: [{ preguntas: [{ tipo: "multiple_choice" }] }, { preguntas: [{ tipo: "file_upload" }] }],
    });

    expect(subirArchivos.checked).toBe(true);
    expect(subirArchivos.disabled).toBe(true);
    expect(screen.getByText(/El examen tiene preguntas de archivo adjunto/)).toBeTruthy();
  });

  it("sin preguntas de archivo deja elegir al profesor", async () => {
    const subirArchivos = await elegirExamenConSEB({
      id: 3,
      titulo: "Parcial sin entrega",
      partes: [{ preguntas: [{ tipo: "multiple_choice" }] }],
    });

    expect(subirArchivos.checked).toBe(false);
    expect(subirArchivos.disabled).toBe(false);
    expect(screen.queryByText(/El examen tiene preguntas de archivo adjunto/)).toBeNull();
  });
});
