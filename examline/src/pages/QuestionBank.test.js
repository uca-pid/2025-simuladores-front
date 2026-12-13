import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import QuestionBank from "./QuestionBank";

jest.mock("../components/BackToMainButton", () => () => null);
jest.mock("../components/Modal", () => () => null);
jest.mock("../components/TagInput", () => () => null);
jest.mock("../components/QuestionCreator", () => ({ onSave }) => (
  <button type="button" onClick={() => onSave({ texto: "¿Cuánto es 2 + 2?", tipo: "numeric" })}>
    Guardar pregunta
  </button>
));

describe("QuestionBank al guardar una pregunta (#56)", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => {});
    jest.spyOn(console, "error").mockImplementation(() => {});
    localStorage.setItem("token", "test-token");
    global.fetch = jest.fn((url, options = {}) => {
      if (options.method === "POST") {
        return Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete global.fetch;
    localStorage.clear();
  });

  it("si falla el guardado deja el formulario abierto y muestra el error", async () => {
    render(<QuestionBank />);
    await screen.findByText(/Mis Preguntas Guardadas \(0\)/);

    fireEvent.click(screen.getByRole("button", { name: /Agregar Pregunta/ }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar pregunta" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/Error al guardar pregunta\. Revisá la conexión/);
    expect(screen.getByRole("button", { name: "Guardar pregunta" })).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/question-bank$/),
      expect.objectContaining({ method: "POST" })
    );
  });
});
