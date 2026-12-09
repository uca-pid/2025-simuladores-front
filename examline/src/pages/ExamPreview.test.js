import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ExamPreview from "./ExamPreview";
import { getSEBPreviewExam } from "../services/api";

const mockRouteParams = { examId: "12" };

jest.mock("react-router-dom", () => ({
  useParams: () => mockRouteParams,
}));

jest.mock("../services/api", () => ({
  getSEBPreviewExam: jest.fn(),
}));

jest.mock("./ExamAttempt", () => {
  const React = require("react");
  return ({ previewExam, previewPartIndex, onBack }) => React.createElement(
    "section",
    null,
    React.createElement("p", null, `Student questions view: ${previewExam.titulo}`),
    React.createElement("p", null, `Question part ${previewPartIndex + 1}`),
    React.createElement("button", { onClick: onBack }, "Finish question part")
  );
});

jest.mock("./ProgrammingExamView", () => {
  const React = require("react");
  return ({ previewExam, previewPartIndex, onPreviewPartComplete }) => React.createElement(
    "section",
    null,
    React.createElement("p", null, `Student programming view: ${previewExam.titulo}`),
    React.createElement("p", null, `Programming part ${previewPartIndex + 1}`),
    React.createElement("button", { onClick: onPreviewPartComplete }, "Finish programming part")
  );
});

const previewExam = {
  id: 12,
  titulo: "Examen de prueba",
  partes: [
    { id: 1, tipo: "multiple_choice", preguntas: [] },
    { id: 2, tipo: "programming", preguntas: [] },
  ],
};

beforeEach(() => {
  delete mockRouteParams.previewToken;
  window.location.hash = "#previewToken=preview-token";
  getSEBPreviewExam.mockResolvedValue(previewExam);
});

afterEach(() => {
  jest.clearAllMocks();
  window.history.replaceState({}, "", "/");
});

test("shows the student screens in order without creating an attempt", async () => {
  window.history.replaceState({}, "", "/#previewToken=preview-token");
  render(<ExamPreview />);

  expect(await screen.findByText("Student questions view: Examen de prueba")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Finish question part" }));

  expect(screen.getByText("Student programming view: Examen de prueba")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Finish programming part" }));

  expect(screen.getByText("Vista previa finalizada")).toBeTruthy();
  expect(getSEBPreviewExam).toHaveBeenCalledTimes(1);
});

test("reads the preview token from the SEB start URL query", async () => {
  window.history.replaceState(
    {},
    "",
    "/exam-preview/12?previewToken=query-preview-token&quitUrl=https%3A%2F%2Fexample.test"
  );
  render(<ExamPreview />);

  expect(await screen.findByText("Student questions view: Examen de prueba")).toBeTruthy();
  expect(getSEBPreviewExam).toHaveBeenCalledWith("12", "query-preview-token");
});

test("reads the preview token from the SEB start path", async () => {
  mockRouteParams.previewToken = "path-preview-token";
  window.history.replaceState({}, "", "/exam-preview/12/path-preview-token");
  render(<ExamPreview />);

  expect(await screen.findByText("Student questions view: Examen de prueba")).toBeTruthy();
  expect(getSEBPreviewExam).toHaveBeenCalledWith("12", "path-preview-token");
});

test("shows guidance and makes no request when the preview token is missing", async () => {
  window.history.replaceState({}, "", "/exam-preview/12");
  render(<ExamPreview />);

  expect(await screen.findByText(
    "Esta vista previa se abre desde el archivo de prueba de SEB que se genera en la ventana del examen."
  )).toBeTruthy();
  expect(getSEBPreviewExam).not.toHaveBeenCalled();
});

test("shows the backend error when the preview token is invalid or expired", async () => {
  window.history.replaceState({}, "", "/exam-preview/12?previewToken=expired-token");
  getSEBPreviewExam.mockRejectedValue(new Error("La vista previa venció"));
  render(<ExamPreview />);

  expect(await screen.findByText("La vista previa venció")).toBeTruthy();
  expect(getSEBPreviewExam).toHaveBeenCalledWith("12", "expired-token");
});

// Ticket #52: quitUrl viene de la URL y no puede ejecutar código en la app
test("does not show the exit button for a javascript: quitUrl, even without a token", async () => {
  window.history.replaceState({}, "", "/exam-preview/12#quitUrl=javascript:alert(document.domain)");
  render(<ExamPreview />);

  await screen.findByText(
    "Esta vista previa se abre desde el archivo de prueba de SEB que se genera en la ventana del examen."
  );
  expect(screen.queryByRole("button", { name: /Salir de SEB/ })).toBeNull();
});

test("does not navigate to a javascript: quitUrl when leaving a loaded preview", async () => {
  window.history.replaceState({}, "", "/exam-preview/12#previewToken=preview-token&quitUrl=javascript:alert(1)");
  render(<ExamPreview />);

  await screen.findByText("Student questions view: Examen de prueba");
  fireEvent.click(screen.getByRole("button", { name: "Finish question part" }));
  fireEvent.click(screen.getByRole("button", { name: "Finish programming part" }));
  fireEvent.click(screen.getAllByRole("button", { name: /Salir de SEB/ })[0]);

  expect(window.location.href).not.toMatch(/^javascript:/);
});

test("without a token, no exit button even with a valid https quitUrl", async () => {
  window.history.replaceState({}, "", "/exam-preview/12#quitUrl=https%3A%2F%2Fexample.test");
  render(<ExamPreview />);

  await screen.findByText(
    "Esta vista previa se abre desde el archivo de prueba de SEB que se genera en la ventana del examen."
  );
  expect(screen.queryByRole("button", { name: /Salir de SEB/ })).toBeNull();
});

// Ticket #74: quitUrl de otro sitio no se usa para salir de SEB
test("does not show the exit button for a quitUrl of another site", async () => {
  window.history.replaceState({}, "", "/exam-preview/12?previewToken=expired-token&quitUrl=https%3A%2F%2Fexample.test");
  getSEBPreviewExam.mockRejectedValue(new Error("La vista previa venció"));
  render(<ExamPreview />);

  await screen.findByText("La vista previa venció");
  expect(screen.queryByRole("button", { name: /Salir de SEB/ })).toBeNull();
});

test("shows the exit button for a quitUrl of the app itself", async () => {
  const quitUrl = encodeURIComponent(`${window.location.origin}/`);
  window.history.replaceState({}, "", `/exam-preview/12?previewToken=expired-token&quitUrl=${quitUrl}`);
  getSEBPreviewExam.mockRejectedValue(new Error("La vista previa venció"));
  render(<ExamPreview />);

  await screen.findByText("La vista previa venció");
  expect(screen.getByRole("button", { name: /Salir de SEB/ })).toBeTruthy();
});
