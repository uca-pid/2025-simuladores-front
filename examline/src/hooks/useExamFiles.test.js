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

  it('si falla el guardado manual, el archivo sigue marcado sin guardar', async () => {
    getExamAttemptFiles.mockResolvedValue([{ filename: 'main.py', content: 'print(1)' }]);
    const { result } = renderHook(() => useExamFiles('1', exam, attempt, jest.fn()));
    await waitFor(() => expect(result.current.filesLoaded).toBe(true));

    act(() => { result.current.handleEditorChange('print(2)'); });
    expect(result.current.unsavedFiles.has('main.py')).toBe(true);

    saveExamAttemptFile.mockRejectedValueOnce(new Error('sin red'));
    await act(async () => { await result.current.handleManualSave(); });

    expect(result.current.unsavedFiles.has('main.py')).toBe(true);
  });

  describe('autoguardado (ticket #75)', () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    const cargarArchivos = async () => {
      jest.useFakeTimers();
      getExamAttemptFiles.mockResolvedValue([{ filename: 'main.py', content: 'print(1)' }]);
      const hook = renderHook(() => useExamFiles('1', exam, attempt, jest.fn()));
      await waitFor(() => expect(hook.result.current.filesLoaded).toBe(true));
      return hook;
    };

    it('si falla lo avisa, y al guardar bien se borra el aviso', async () => {
      const { result } = await cargarArchivos();
      saveExamAttemptFile.mockRejectedValueOnce(new Error('sin red'));

      act(() => { result.current.handleEditorChange('print(2)'); });
      await act(async () => { jest.advanceTimersByTime(5000); });
      expect(result.current.errorAutoguardado).toMatch(/main\.py/);

      act(() => { result.current.handleEditorChange('print(3)'); });
      await act(async () => { jest.advanceTimersByTime(5000); });
      expect(result.current.errorAutoguardado).toBeNull();
      expect(saveExamAttemptFile).toHaveBeenLastCalledWith('1', 'main.py', 'print(3)');
    });

    it('guarda aunque el alumno no deje de escribir', async () => {
      const { result } = await cargarArchivos();

      for (let i = 0; i < 16; i++) {
        act(() => { result.current.handleEditorChange(`print(${i})`); });
        await act(async () => { jest.advanceTimersByTime(2000); });
      }

      expect(saveExamAttemptFile).toHaveBeenCalled();
    });
  });
});

