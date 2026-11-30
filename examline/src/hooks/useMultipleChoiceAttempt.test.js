import { renderHook, waitFor, act } from '@testing-library/react';
import { useMultipleChoiceAttempt } from './useMultipleChoiceAttempt';
import { checkExamAttempt, startExamAttempt, getExamById, saveDraftAnswers } from '../services/api';

jest.mock('../services/api', () => ({
  checkExamAttempt: jest.fn(),
  startExamAttempt: jest.fn(),
  getExamById: jest.fn(),
  advancePart: jest.fn(),
  continuePart: jest.fn(),
  saveDraftAnswers: jest.fn(),
}));

describe('useMultipleChoiceAttempt: restaurar respuestas', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    checkExamAttempt.mockResolvedValue({ hasAttempt: true, attempt: { estado: 'en_progreso' } });
    startExamAttempt.mockResolvedValue({
      id: 5,
      estado: 'en_progreso',
      ordenPreguntas: null,
      respuestasBorrador: { 10: 1, 11: 'Paris' },
    });
    getExamById.mockResolvedValue({
      currentPartIndex: 0,
      partStatus: 'en_curso',
      partes: [{
        tipo: 'multiple_choice',
        preguntas: [
          { id: 10, tipo: 'multiple_choice', opciones: ['a', 'b', 'c'] },
          { id: 11, tipo: 'short_answer', opciones: [] },
        ],
      }],
    });
    saveDraftAnswers.mockResolvedValue({});
  });

  it('con sessionStorage vacío restaura el borrador del servidor', async () => {
    const { result } = renderHook(() => useMultipleChoiceAttempt('1', '7', jest.fn()));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.respuestas).toEqual({ 10: 1, 11: 'Paris' });
  });

  it('lo de sessionStorage (más nuevo) gana sobre el borrador del servidor', async () => {
    sessionStorage.setItem('exam_1_respuestas', JSON.stringify({ 10: 2 }));

    const { result } = renderHook(() => useMultipleChoiceAttempt('1', '7', jest.fn()));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.respuestas).toEqual({ 10: 2, 11: 'Paris' });
  });

  it('si el autoguardado falla lo avisa y reintenta solo', async () => {
    const { result } = renderHook(() => useMultipleChoiceAttempt('1', '7', jest.fn()));
    await waitFor(() => expect(result.current.loading).toBe(false));

    jest.useFakeTimers();
    try {
      saveDraftAnswers.mockReset();
      saveDraftAnswers.mockRejectedValueOnce(new Error('sin red')).mockResolvedValue({});

      act(() => { result.current.updateRespuesta(10, 2); });
      await act(async () => { jest.advanceTimersByTime(1500); });
      expect(result.current.estadoAutoguardado).toBe('error');

      // Reintento a los 5 s y autoguardado 1,5 s después
      await act(async () => { jest.advanceTimersByTime(5000); });
      await act(async () => { jest.advanceTimersByTime(1500); });
      expect(saveDraftAnswers).toHaveBeenCalledTimes(2);
      expect(result.current.estadoAutoguardado).toBe('guardado');
    } finally {
      jest.useRealTimers();
    }
  });
});

