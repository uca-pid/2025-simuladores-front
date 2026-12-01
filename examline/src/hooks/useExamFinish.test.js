import { renderHook, act } from '@testing-library/react';
import { useExamFinish } from './useExamFinish';
import { saveSubmissionFiles, advancePart } from '../services/api';

jest.mock('../services/api', () => ({
  saveSubmissionFiles: jest.fn(),
  advancePart: jest.fn(),
}));

const params = (overrides = {}) => ({
  examId: '1',
  attempt: { id: 5 },
  files: [{ filename: 'main.py', content: 'viejo' }],
  fileCache: { 'main.py': 'nuevo' },
  code: 'nuevo',
  currentFileName: 'main.py',
  getMainFileName: () => 'main.py',
  saveUnsavedFiles: jest.fn().mockResolvedValue(),
  isInSEB: false,
  closeSEB: jest.fn(),
  navigate: jest.fn(),
  setError: jest.fn(),
  setLoading: jest.fn(),
  ...overrides,
});

describe('useExamFinish', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    saveSubmissionFiles.mockResolvedValue({});
    advancePart.mockResolvedValue({ estado: 'en_progreso', partStatus: 'esperando_continuar' });
  });

  it('guarda los cambios sin guardar antes de cerrar la parte', async () => {
    const orden = [];
    const p = params({ saveUnsavedFiles: jest.fn(async () => { orden.push('guardar'); }) });
    advancePart.mockImplementation(async () => { orden.push('advance'); return { estado: 'en_progreso' }; });

    const { result } = renderHook(() => useExamFinish(p));
    await act(() => result.current.finishExam());

    expect(orden).toEqual(['guardar', 'advance']);
  });

  it('si el guardado falla no finaliza y avisa', async () => {
    const p = params({ saveUnsavedFiles: jest.fn().mockRejectedValue(new Error('No se pudieron guardar: main.py')) });

    const { result } = renderHook(() => useExamFinish(p));
    await act(() => result.current.finishExam());

    expect(advancePart).not.toHaveBeenCalled();
    expect(saveSubmissionFiles).not.toHaveBeenCalled();
    expect(p.setError).toHaveBeenCalledWith(expect.stringContaining('No se finalizó'));
  });
});
