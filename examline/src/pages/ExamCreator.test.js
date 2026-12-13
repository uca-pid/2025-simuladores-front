import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import ExamCreator from "./ExamCreator";
import { createExam, getExamById } from "../services/api";
import { claveBorradorExamen } from "../utils/borradorExamen";

const mockNavigate = jest.fn();
let mockSearchParams = new URLSearchParams();
const mockAuth = { user: { userId: 1, rol: "professor" } };

jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [mockSearchParams],
}));

jest.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockAuth,
}));

jest.mock("../services/api", () => ({
  createExam: jest.fn(),
  updateExam: jest.fn(),
  getExamById: jest.fn(),
}));

jest.mock("../components/BackToMainButton", () => () => null);
jest.mock("../components/ExamPartBuilder", () => ({
  __esModule: true,
  default: () => null,
  PROG_TABS: [{ key: "consigna", label: "Consigna" }],
}));
jest.mock("../components/ExamPartQuestionSettings", () => () => null);
jest.mock("../components/ExamPartProgrammingSettings", () => () => null);
jest.mock("../components/OptionImage", () => () => null);

const parteConPool = (cantidades) => ({
  localId: "p1",
  tipo: "multiple_choice",
  preguntas: [
    { id: 1, tipo: "multiple_choice", texto: "¿Cuánto es 2 + 2?", opciones: ["3", "4"], correcta: 1, dificultad: "media" },
  ],
  puntajePersonalizado: false,
  cantidadPreguntas: null,
  ...cantidades,
});

describe("ExamCreator (#56)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    window.scrollTo = jest.fn();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("no deja publicar una parte por dificultad que pide 0 preguntas en total", () => {
    localStorage.setItem(claveBorradorExamen(1), JSON.stringify({
      titulo: "Parcial",
      ordenAleatorio: false,
      partes: [parteConPool({ cantidadFaciles: 0, cantidadMedias: 0, cantidadDificiles: 0 })],
    }));

    render(<ExamCreator />);
    fireEvent.click(screen.getByRole("button", { name: /Revisar y publicar/ }));
    fireEvent.click(screen.getByRole("button", { name: /Publicar Examen/ }));

    expect(screen.getByText(/La parte 1 sortea preguntas por dificultad pero pide 0 en total/)).toBeTruthy();
    expect(createExam).not.toHaveBeenCalled();
  });

  it("carga solo el borrador del profesor y borra el de la clave compartida", () => {
    localStorage.setItem("examCreatorDraft", JSON.stringify({ titulo: "Borrador de otro profesor", partes: [] }));

    const { unmount } = render(<ExamCreator />);

    expect(screen.getByPlaceholderText("Ingresa el título del examen").value).toBe("");
    expect(localStorage.getItem("examCreatorDraft")).toBeNull();
    unmount();

    localStorage.setItem(claveBorradorExamen(1), JSON.stringify({ titulo: "Mi borrador", partes: [] }));
    render(<ExamCreator />);
    expect(screen.getByPlaceholderText("Ingresa el título del examen").value).toBe("Mi borrador");
  });

  it("al editar un examen avisa antes de salir si hay cambios sin guardar", async () => {
    mockSearchParams = new URLSearchParams("editId=9");
    getExamById.mockResolvedValue({ id: 9, titulo: "Parcial", ordenAleatorio: false, partes: [] });

    render(<ExamCreator />);
    const campo = await screen.findByDisplayValue("Parcial");

    const sinCambios = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(sinCambios);
    expect(sinCambios.defaultPrevented).toBe(false);

    fireEvent.change(campo, { target: { value: "Parcial corregido" } });
    const conCambios = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(conCambios);
    expect(conCambios.defaultPrevented).toBe(true);
  });
});
