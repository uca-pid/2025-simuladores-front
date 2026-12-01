import { act, renderHook, waitFor } from '@testing-library/react';
import { useMultipleChoiceAttempt } from './useMultipleChoiceAttempt';
import {
  getExamById,
  checkExamAttempt,
  startExamAttempt,
  advancePart,
  continuePart,
  saveDraftAnswers,
  exchangeSEBSession,
  getSEBExchangeCode,
} from '../services/api';

jest.mock('../services/api', () => ({
  getExamById: jest.fn(),
  checkExamAttempt: jest.fn(),
  startExamAttempt: jest.fn(),
  advancePart: jest.fn(),
  continuePart: jest.fn(),
  saveDraftAnswers: jest.fn(),
  exchangeSEBSession: jest.fn(),
  getSEBExchangeCode: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  getSEBExchangeCode.mockReturnValue(null);
});

describe('useMultipleChoiceAttempt: vista previa', () => {
  it('mantiene las respuestas en memoria sin iniciar ni guardar un intento', async () => {
    const previewExam = {
      id: 12,
      titulo: 'Preview',
      partes: [{
        id: 3,
        tipo: 'multiple_choice',
        preguntas: [{ id: 42, tipo: 'multiple_choice', opciones: ['A', 'B'] }],
      }],
    };
    const { result } = renderHook(() => useMultipleChoiceAttempt(
      '12',
      null,
      jest.fn(),
      { previewExam, previewPartIndex: 0 }
    ));

    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.updateRespuesta(42, 1));

    expect(result.current.respuestas).toEqual({ 42: 1 });
    expect(sessionStorage.getItem('exam_12_respuestas')).toBeNull();
    expect(checkExamAttempt).not.toHaveBeenCalled();
    expect(startExamAttempt).not.toHaveBeenCalled();
    expect(advancePart).not.toHaveBeenCalled();
    expect(saveDraftAnswers).not.toHaveBeenCalled();
    expect(getExamById).not.toHaveBeenCalled();
    expect(continuePart).not.toHaveBeenCalled();
    expect(exchangeSEBSession).not.toHaveBeenCalled();
  });
});

describe('useMultipleChoiceAttempt: restaurar respuestas', () => {
  beforeEach(() => {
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

  it('canjea el código SEB antes de cargar el intento y sigue restaurando el borrador', async () => {
    getSEBExchangeCode.mockReturnValue('codigo-seb');
    exchangeSEBSession.mockResolvedValue({});

    const { result } = renderHook(() => useMultipleChoiceAttempt('1', '7', jest.fn()));

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(exchangeSEBSession).toHaveBeenCalledWith('codigo-seb');
    expect(result.current.respuestas).toEqual({ 10: 1, 11: 'Paris' });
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
