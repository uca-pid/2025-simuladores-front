import { renderHook, waitFor } from '@testing-library/react';
import { useExamAttempt } from './useExamAttempt';
import { getExamById, checkExamAttempt, startExamAttempt, getSEBExchangeCode } from '../services/api';

jest.mock('../services/api', () => ({
  getExamById: jest.fn(),
  checkExamAttempt: jest.fn(),
  startExamAttempt: jest.fn(),
  continuePart: jest.fn(),
  exchangeSEBSession: jest.fn(),
  getSEBExchangeCode: jest.fn(),
}));

describe('useExamAttempt (#56)', () => {
  const navigate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    getSEBExchangeCode.mockReturnValue(null);
    getExamById.mockResolvedValue({
      id: 1,
      partes: [{ id: 1, tipo: 'programming', codigoInicial: '' }],
      currentPartIndex: 0,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('con el intento ya finalizado vuelve a /student-exam, una ruta que existe', async () => {
    checkExamAttempt.mockResolvedValue({ hasAttempt: true, attempt: { id: 5, estado: 'finalizado' } });

    const { result } = renderHook(() => useExamAttempt('1', '3', navigate));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(navigate).toHaveBeenCalledWith('/student-exam', { replace: true });
  });

  it('si no se puede iniciar muestra el motivo real del error', async () => {
    checkExamAttempt.mockResolvedValue({ hasAttempt: false });
    startExamAttempt.mockRejectedValue(new Error('La ventana de examen está cerrada'));

    const { result } = renderHook(() => useExamAttempt('1', '3', navigate));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('La ventana de examen está cerrada');
  });
});
