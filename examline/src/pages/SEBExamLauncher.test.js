import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import SEBExamLauncher from "./SEBExamLauncher";
import { createSEBDownload } from "../services/api";

let mockSearchParams = new URLSearchParams();
const mockNavigate = jest.fn();

jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [mockSearchParams],
}));

jest.mock("../services/api", () => ({
  createSEBDownload: jest.fn(),
}));

function renderLauncher(search = "?examId=12&windowId=8") {
  mockSearchParams = new URLSearchParams(search);
  return render(<SEBExamLauncher />);
}

beforeEach(() => {
  mockNavigate.mockReset();
  localStorage.removeItem("token");
  sessionStorage.clear();
  createSEBDownload.mockReset();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("reports missing exam or window parameters without requesting a SEB file", async () => {
  renderLauncher("?examId=12");

  expect((await screen.findByRole("alert")).textContent).toContain(
    "Faltan datos del examen o de la ventana."
  );
  expect(createSEBDownload).not.toHaveBeenCalled();
});

test("reports a missing student token and does not request a SEB file", async () => {
  renderLauncher();

  expect((await screen.findByRole("alert")).textContent).toContain(
    "La sesión venció. Volvé a iniciar sesión para abrir el examen."
  );
  expect(createSEBDownload).not.toHaveBeenCalled();
});

test("shows backend errors returned while generating the SEB file", async () => {
  localStorage.setItem("token", "student-token");
  createSEBDownload.mockRejectedValue(new Error("No estás inscrito en esta ventana"));

  renderLauncher();

  expect((await screen.findByRole("alert")).textContent).toContain(
    "No estás inscrito en esta ventana"
  );
  expect(createSEBDownload).toHaveBeenCalledWith("12", "8", "student-token");
});

test("reports a network failure when generating the SEB file", async () => {
  localStorage.setItem("token", "student-token");
  createSEBDownload.mockRejectedValue(new TypeError("Failed to fetch"));

  renderLauncher();

  expect((await screen.findByRole("alert")).textContent).toContain("Failed to fetch");
});

test("reports an incomplete download response instead of showing an unusable launch screen", async () => {
  localStorage.setItem("token", "student-token");
  createSEBDownload.mockResolvedValue({ sebUrl: "seb://exam.example.org" });

  renderLauncher();

  expect((await screen.findByRole("alert")).textContent).toContain(
    "El backend no devolvió los enlaces de apertura y descarga del archivo SEB."
  );
});

test("clears the SEB marker and returns to inscriptions after a launch failure", async () => {
  localStorage.setItem("token", "student-token");
  sessionStorage.setItem("openedSEB", "true");
  createSEBDownload.mockRejectedValue(new Error("Error de servidor"));

  renderLauncher();
  fireEvent.click(await screen.findByRole("button", { name: "Volver a Mis Inscripciones" }));

  expect(mockNavigate).toHaveBeenCalledWith("/student-exam");
  expect(sessionStorage.getItem("openedSEB")).toBeNull();
});
