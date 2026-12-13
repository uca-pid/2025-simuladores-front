import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import GradingPage from "./GradingPage";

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

jest.mock("../components/AttemptsSidebar", () => () => null);
jest.mock("../components/ManualGradingModal", () => () => null);
jest.mock("../components/BackToMainButton", () => () => null);
jest.mock("../components/Modal", () => () => null);
jest.mock("../components/MoodleIntegration", () => () => null);

const respuesta = (ok, body) =>
  Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });

describe("GradingPage al cargar los intentos (#56)", () => {
  afterEach(() => {
    delete global.fetch;
  });

  it("si la respuesta no es ok muestra el error con reintento y no 'Sin intentos'", async () => {
    let intentosOk = false;
    global.fetch = jest.fn((url) => {
      if (url.endsWith("/exam-windows/profesor")) {
        return respuesta(true, [{ id: 3, nombre: "Final", examId: 1, notasPublicadas: false }]);
      }
      return intentosOk ? respuesta(true, []) : respuesta(false, {});
    });

    render(<GradingPage />);

    expect((await screen.findByRole("alert")).textContent).toMatch(/No se pudieron cargar los intentos de los alumnos/);
    expect(screen.queryByText("Sin intentos finalizados")).toBeNull();

    intentosOk = true;
    fireEvent.click(screen.getByRole("button", { name: /Reintentar/ }));

    expect(await screen.findByText("Sin intentos finalizados")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
