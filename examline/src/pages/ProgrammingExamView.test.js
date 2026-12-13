import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import ProgrammingExamView from './ProgrammingExamView';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  useParams: () => ({ examId: '1' }),
  useLocation: () => ({ search: '?windowId=3' }),
  useNavigate: () => mockNavigate,
}));

jest.mock('@monaco-editor/react', () => () => null);
jest.mock('../components/EnunciadoArchivoViewer', () => () => null);
jest.mock('../components/CsvDatasetViewer', () => () => null);
jest.mock('../components/PartBreakScreen', () => () => null);
jest.mock('../components/SEBExamDiagnostic', () => () => null);
jest.mock('../components/ExamCountdown', () => () => null);

const mockExam = {
  id: 1,
  titulo: 'Parcial de Python',
  tipo: 'programming',
  lenguajeProgramacion: 'python',
  enunciadoProgramacion: 'Sumar dos números',
  partes: [{ id: 1, tipo: 'programming' }],
  currentPartIndex: 0,
};
const mockAttempt = { id: 5, estado: 'en_progreso' };

jest.mock('../hooks', () => {
  const { useState } = jest.requireActual('react');
  return {
    useSEB: () => ({ isInSEB: false, closeSEB: jest.fn() }),
    // Estado real: un error de carga reemplaza la pantalla
    useExamAttempt: () => {
      const [error, setError] = useState(null);
      return {
        exam: mockExam,
        attempt: mockAttempt,
        loading: false,
        setLoading: jest.fn(),
        error,
        setError,
        continueToNextPart: jest.fn(),
      };
    },
    // Guardar falla y avisa por el setError que le pasa la vista
    useExamFiles: (examId, exam, attempt, setError) => ({
      code: 'print(1)',
      files: [{ filename: 'main.py', content: 'print(1)' }],
      currentFileName: 'main.py',
      showFileManager: false,
      setShowFileManager: jest.fn(),
      newFileName: '',
      setNewFileName: jest.fn(),
      fileOperationLoading: false,
      saving: false,
      lastSaved: null,
      errorAutoguardado: null,
      fileCache: {},
      filesLoaded: true,
      filesLoadError: null,
      fetchFiles: jest.fn(),
      unsavedFiles: new Set(['main.py']),
      draggedTab: null,
      hiddenFiles: new Set(),
      showDeleteModal: false,
      setShowDeleteModal: jest.fn(),
      fileToDelete: '',
      setFileToDelete: jest.fn(),
      isOnSaveCooldown: false,
      getMainFileName: () => 'main.py',
      saveUnsavedFiles: jest.fn(),
      isMainFile: (name) => name === 'main.py',
      handleEditorChange: jest.fn(),
      handleEditorMount: jest.fn(),
      handleManualSave: () => setError('Error guardando archivo: Failed to fetch'),
      loadFile: jest.fn(),
      hideFile: jest.fn(),
      showFile: jest.fn(),
      requestDeleteFile: jest.fn(),
      deleteFile: jest.fn(),
      createNewFile: jest.fn(),
      handleDragStart: jest.fn(),
      handleDragEnd: jest.fn(),
      handleDragOver: jest.fn(),
      handleDrop: jest.fn(),
    }),
    useCodeCompiler: () => ({
      isCompiling: false,
      isOnCompileCooldown: false,
      compilationResult: null,
      userInput: '',
      setUserInput: jest.fn(),
      handleCompile: jest.fn(),
    }),
    useExamFinish: () => ({ finishExam: jest.fn() }),
    useAttemptStatus: () => null,
    useAttemptHeartbeat: () => {},
  };
});

describe('ProgrammingExamView con un error al guardar (#56)', () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it('deja al alumno en el editor y muestra el aviso', () => {
    render(<ProgrammingExamView />);

    fireEvent.click(screen.getByRole('button', { name: /Guardar/ }));

    expect(screen.getByRole('alert').textContent).toMatch(/Error guardando archivo: Failed to fetch/);
    expect(screen.getByText('Parcial de Python')).toBeTruthy();
    expect(screen.queryByText('Volver al inicio')).toBeNull();
    expect(screen.getByRole('button', { name: /Guardar/ })).toBeTruthy();
  });
});
