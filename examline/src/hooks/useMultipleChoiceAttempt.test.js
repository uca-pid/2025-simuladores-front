import { act, renderHook, waitFor } from "@testing-library/react";
import { useMultipleChoiceAttempt } from "./useMultipleChoiceAttempt";
import {
  getExamById,
  checkExamAttempt,
  startExamAttempt,
  advancePart,
  continuePart,
  saveDraftAnswers,
  exchangeSEBSession,
} from "../services/api";

jest.mock("../services/api", () => ({
  getExamById: jest.fn(),
  checkExamAttempt: jest.fn(),
  startExamAttempt: jest.fn(),
  advancePart: jest.fn(),
  continuePart: jest.fn(),
  saveDraftAnswers: jest.fn(),
  exchangeSEBSession: jest.fn(),
}));

test("keeps preview answers in memory without starting or saving an attempt", async () => {
  sessionStorage.clear();
  const previewExam = {
    id: 12,
    titulo: "Preview",
    partes: [{
      id: 3,
      tipo: "multiple_choice",
      preguntas: [{ id: 42, tipo: "multiple_choice", opciones: ["A", "B"] }],
    }],
  };
  const { result } = renderHook(() => useMultipleChoiceAttempt(
    "12",
    null,
    jest.fn(),
    { previewExam, previewPartIndex: 0 }
  ));

  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.updateRespuesta(42, 1));

  expect(result.current.respuestas).toEqual({ 42: 1 });
  expect(sessionStorage.getItem("exam_12_respuestas")).toBeNull();
  expect(checkExamAttempt).not.toHaveBeenCalled();
  expect(startExamAttempt).not.toHaveBeenCalled();
  expect(advancePart).not.toHaveBeenCalled();
  expect(saveDraftAnswers).not.toHaveBeenCalled();
  expect(getExamById).not.toHaveBeenCalled();
  expect(continuePart).not.toHaveBeenCalled();
  expect(exchangeSEBSession).not.toHaveBeenCalled();
});
