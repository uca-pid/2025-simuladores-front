import { renderHook, act, waitFor } from '@testing-library/react';
import { useManualGrading } from './useManualGrading';
import { getAttemptProfessorView, saveManualGrade } from '../services/api';

jest.mock('../services/api', () => ({
  getAttemptProfessorView: jest.fn(),
  getReferenceFiles: jest.fn(),
  executeCodeForGrading: jest.fn(),
  saveManualGrade: jest.fn(),
}));

const intento = (id) => ({ id, examId: 1, exam: { partes: [{ tipo: 'multiple_choice' }] } });

/** Promesa que se resuelve cuando el test lo indica. */
const diferida = () => {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
};

describe('useManualGrading', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    saveManualGrade.mockResolvedValue({});
  });

  it('si la respuesta del intento anterior llega tarde, no pisa al actual', async () => {
    const deB = diferida();
    const deC = diferida();
    getAttemptProfessorView.mockImplementation(id => (id === 'B' ? deB.promise : deC.promise));

    const { result, rerender } = renderHook(({ id }) => useManualGrading(id), { initialProps: { id: 'B' } });
    rerender({ id: 'C' });

    // Llega primero C y después B (red lenta)
    await act(async () => { deC.resolve(intento('C')); });
    await act(async () => { deB.resolve(intento('B')); });

    expect(result.current.attempt.id).toBe('C');

    await act(async () => { await result.current.saveGrade(7); });
    expect(saveManualGrade).toHaveBeenCalledWith('C', 7);
  });

  it('si la carga falla no muestra el intento anterior ni guarda', async () => {
    getAttemptProfessorView.mockResolvedValueOnce(intento('A'));
    const { result, rerender } = renderHook(({ id }) => useManualGrading(id), { initialProps: { id: 'A' } });
    await waitFor(() => expect(result.current.attempt?.id).toBe('A'));

    getAttemptProfessorView.mockRejectedValueOnce(new Error('falló'));
    rerender({ id: 'B' });
    await waitFor(() => expect(result.current.loadError).toBe(true));

    expect(result.current.attempt).toBeNull();
    let guardado;
    await act(async () => { guardado = await result.current.saveGrade(7); });
    expect(guardado).toBe(false);
    expect(saveManualGrade).not.toHaveBeenCalled();
  });
});
