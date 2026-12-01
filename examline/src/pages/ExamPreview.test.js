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
