import { renderHook, act, waitFor } from '@testing-library/react';
import { useExamFiles } from './useExamFiles';
import { getExamAttemptFiles, saveExamAttemptFile } from '../services/api';

jest.mock('../services/api', () => ({
  getExamAttemptFiles: jest.fn(),
  saveExamAttemptFile: jest.fn(),
  deleteExamAttemptFile: jest.fn(),
}));

const exam = { lenguajeProgramacion: 'python', codigoInicial: '' };
const attempt = { id: 5 };

describe('useExamFiles: carga de archivos', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    saveExamAttemptFile.mockResolvedValue({});
  });

  it('si la carga falla avisa, no guarda y frena la entrega', async () => {
    getExamAttemptFiles.mockRejectedValue(new Error('sin red'));
    const { result } = renderHook(() => useExamFiles('1', exam, attempt, jest.fn()));

    await waitFor(() => expect(result.current.filesLoadError).toBeTruthy());
    expect(result.current.filesLoaded).toBe(false);

    await act(async () => { await result.current.saveCurrentFile('main.py', 'algo nuevo'); });
    await expect(result.current.saveUnsavedFiles()).rejects.toThrow('no se cargaron');
    expect(saveExamAttemptFile).not.toHaveBeenCalled();
  });

  it('al reintentar y cargar bien, se puede guardar', async () => {
    getExamAttemptFiles.mockRejectedValueOnce(new Error('sin red'));
    const { result } = renderHook(() => useExamFiles('1', exam, attempt, jest.fn()));
    await waitFor(() => expect(result.current.filesLoadError).toBeTruthy());

    getExamAttemptFiles.mockResolvedValue([{ filename: 'main.py', content: 'print(1)' }]);
    await act(async () => { await result.current.fetchFiles(); });

    expect(result.current.filesLoaded).toBe(true);
    expect(result.current.filesLoadError).toBeNull();
    expect(result.current.code).toBe('print(1)');
  });
});
