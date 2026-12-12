import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import ManualGradingModal from './ManualGradingModal';
import { useManualGrading } from '../hooks/useManualGrading';

jest.mock('@monaco-editor/react', () => () => null);
jest.mock('../hooks/useManualGrading', () => ({ useManualGrading: jest.fn() }));

const parte1 = { id: 11, orden: 1, tipo: 'programming', lenguajeProgramacion: 'python', testCases: [{ description: 'parte 1' }] };
const parte2 = { id: 12, orden: 2, tipo: 'programming', lenguajeProgramacion: 'python', testCases: [{ description: 'parte 2' }] };

// Ticket #76: con dos partes de programación hay dos main.py
const attempt = {
  id: 5,
  puntaje: null,
  calificacionManual: null,
  exam: { partes: [parte1, parte2] },
  manualFiles: [
    { filename: 'main.py', content: 'print(2)', partId: 12 },
    { filename: 'main.py', content: 'print(1)', partId: 11 },
  ],
  submissionFiles: [],
};

describe('ManualGradingModal con varias partes de programación', () => {
  const executeCode = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useManualGrading.mockReturnValue({
      loading: false,
      attempt,
      executing: false,
      executionResult: null,
      setExecutionResult: jest.fn(),
      saving: false,
      referenceFiles: [],
      loadingReferenceFiles: false,
      executeCode,
      saveGrade: jest.fn(),
    });
  });

  it('muestra a qué parte pertenece cada archivo y arranca por el main de la parte 1', () => {
    render(<ManualGradingModal attemptId={5} onBack={jest.fn()} />);

    const selector = screen.getAllByRole('combobox')[0];
    expect(screen.getAllByRole('option', { name: 'Parte 1 · main.py' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('option', { name: 'Parte 2 · main.py' }).length).toBeGreaterThan(0);
    expect(selector.options[selector.selectedIndex].textContent).toBe('Parte 1 · main.py');
  });

  it('ejecuta con los casos de prueba de la parte del archivo elegido', () => {
    render(<ManualGradingModal attemptId={5} onBack={jest.fn()} />);

    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: '0' } });
    fireEvent.click(screen.getAllByRole('button', { name: /Ejecutar/ })[0]);

    expect(executeCode).toHaveBeenCalledWith(expect.objectContaining({ testCases: parte2.testCases }));
  });
});

describe('ManualGradingModal al pasar de un alumno a otro (#55)', () => {
  const saveGrade = jest.fn();
  const hook = (intento) => ({
    loading: false,
    attempt: intento,
    executing: false,
    executionResult: null,
    setExecutionResult: jest.fn(),
    saving: false,
    referenceFiles: [],
    loadingReferenceFiles: false,
    executeCode: jest.fn(),
    saveGrade,
  });
  const intentoA = { ...attempt, id: 5, calificacionManual: 8 };
  const intentoB = { ...attempt, id: 6, calificacionManual: null };

  beforeEach(() => {
    jest.clearAllMocks();
    saveGrade.mockResolvedValue(true);
  });

  it('el campo de nota arranca vacío y no se guarda la nota del alumno anterior', () => {
    useManualGrading.mockReturnValue(hook(intentoA));
    const { rerender } = render(<ManualGradingModal attemptId={5} onBack={jest.fn()} />);
    expect(screen.getByText(/8\.0%/)).toBeTruthy();

    useManualGrading.mockReturnValue(hook(intentoB));
    rerender(<ManualGradingModal attemptId={6} onBack={jest.fn()} />);

    const campo = screen.getByPlaceholderText('Nota manual');
    expect(campo.value).toBe('');
    const guardar = screen.getByRole('button', { name: /Guardar Calificación/ });
    expect(guardar.disabled).toBe(true);
    fireEvent.click(guardar);
    expect(saveGrade).not.toHaveBeenCalled();
  });
});
