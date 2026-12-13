import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import WindowInscriptionsPage from "./WindowInscriptions";

const mockNavigate = jest.fn();
// Mismo objeto en cada render: si no, el efecto de carga se vuelve a disparar
const mockAuth = {
  user: { id: 1, rol: "professor" },
  token: "test-professor-token",
};

jest.mock("react-router-dom", () => ({
  useParams: () => ({ windowId: "3" }),
  useNavigate: () => mockNavigate,
}));

jest.mock("../contexts/AuthContext", () => ({
  useAuth: () => mockAuth,
}));

jest.mock("../components/BackToMainButton", () => () => null);

const ventana = { id: 3, codigo: "ABC123", exam: { id: 1, titulo: "Parcial de Python" } };
const inscripcion = {
  id: 9,
  inscribedAt: "2026-11-29T00:00:00.000Z",
  user: { nombre: "Ana Pérez", email: "ana@example.com" },
};

const respuesta = (ok, body, status = ok ? 200 : 500) =>
  Promise.resolve({ ok, status, json: () => Promise.resolve(body) });

describe("WindowInscriptions (#56)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete global.fetch;
  });

  it("si fallan las inscripciones muestra el error con reintento en lugar de la lista vacía", async () => {
    let inscripcionesOk = false;
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/exam-windows/profesor")) return respuesta(true, [ventana]);
      return inscripcionesOk ? respuesta(true, [inscripcion]) : respuesta(false, {});
    });

    render(<WindowInscriptionsPage />);

    expect(await screen.findByText("No se pudieron cargar las inscripciones.")).toBeTruthy();
    expect(screen.queryByText("Sin inscripciones")).toBeNull();

    inscripcionesOk = true;
    fireEvent.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByText("Ana Pérez")).toBeTruthy();
    expect(screen.queryByText("No se pudieron cargar las inscripciones.")).toBeNull();
  });

  it("ya no muestra la gestión de presentismo", async () => {
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/exam-windows/profesor")) return respuesta(true, [{ ...ventana, requierePresente: true }]);
      return respuesta(true, [inscripcion]);
    });

    render(<WindowInscriptionsPage />);
    await screen.findByText("Ana Pérez");

    expect(screen.queryByText(/presentismo/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /presente/i })).toBeNull();
  });

  it("el aviso de error al dar de baja queda abierto", async () => {
    global.fetch = jest.fn((url, options = {}) => {
      if (options.method === "DELETE") return respuesta(false, { error: "La ventana ya está en curso" }, 400);
      if (url.endsWith("/exam-windows/profesor")) return respuesta(true, [ventana]);
      return respuesta(true, [inscripcion]);
    });

    render(<WindowInscriptionsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Dar de baja/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(await screen.findByText("La ventana ya está en curso")).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByText("La ventana ya está en curso")).toBeTruthy();
  });
});
