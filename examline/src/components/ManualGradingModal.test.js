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

describe('ManualGradingModal al guardar la nota manual (#56)', () => {
  const saveGrade = jest.fn();
  const onSave = jest.fn();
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

  beforeEach(() => {
    jest.clearAllMocks();
    useManualGrading.mockReturnValue(hook({ ...attempt, calificacionManual: null }));
  });

  it('muestra el error y sigue en modo edición si falla el guardado', async () => {
    saveGrade.mockResolvedValue(false);
    render(<ManualGradingModal attemptId={5} onBack={jest.fn()} onSave={onSave} />);

    fireEvent.change(screen.getByPlaceholderText('Nota manual'), { target: { value: '70' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar Calificación/ }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/No se pudo guardar la calificación/);
    expect(saveGrade).toHaveBeenCalledWith(70);
    expect(screen.getByPlaceholderText('Nota manual').value).toBe('70');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('avisa si la nota está fuera de 0 a 100 y no la guarda', async () => {
    render(<ManualGradingModal attemptId={5} onBack={jest.fn()} onSave={onSave} />);

    fireEvent.change(screen.getByPlaceholderText('Nota manual'), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar Calificación/ }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/entre 0 y 100/);
    expect(saveGrade).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText('Nota manual')).toBeTruthy();
  });

  it('el desglose cuenta como correctas las de completar y unir que el back aprobó', () => {
    const parteMC = {
      id: 21,
      orden: 1,
      tipo: 'multiple_choice',
      preguntas: [
        { id: 1, tipo: 'fill_in_blank', opciones: ['uno', 'dos', 'tres'], correcta: 2, puntos: 1 },
        { id: 2, tipo: 'matching', opciones: ['A', 'B', 'a', 'b'], correcta: 2, puntos: 1 },
      ],
    };
    useManualGrading.mockReturnValue(hook({
      id: 7,
      puntaje: 100,
      calificacionManual: null,
      exam: { partes: [parteMC] },
      respuestas: [
        { preguntaId: 1, valor: [0, 1] },
        { preguntaId: 2, valor: [2, 3] },
      ],
      manualFiles: [],
      submissionFiles: [],
    }));
    render(<ManualGradingModal attemptId={7} onBack={jest.fn()} />);

    expect(screen.getByText('2 de 2 preguntas correctas')).toBeTruthy();
  });

  it('sólo muestra como archivo adjuntado un link de Cloudinary', () => {
    const subido = 'https://api.cloudinary.com/v1_1/demo/raw/download?public_id=student-answer-files%2F7-1-2.pdf';
    const externo = 'https://docs.google.com/document/d/abc/edit';
    useManualGrading.mockReturnValue(hook({
      id: 8,
      puntaje: null,
      calificacionManual: null,
      exam: { partes: [{
        id: 22,
        orden: 1,
        tipo: 'multiple_choice',
        preguntas: [
          { id: 1, tipo: 'file_upload', texto: 'Subí el informe', puntos: 1 },
          { id: 2, tipo: 'file_upload', texto: 'Subí el anexo', puntos: 1 },
        ],
      }] },
      respuestas: [
        { preguntaId: 1, valor: subido },
        { preguntaId: 2, valor: externo },
      ],
      manualFiles: [],
      submissionFiles: [],
    }));
    render(<ManualGradingModal attemptId={8} onBack={jest.fn()} />);

    const links = screen.getAllByRole('link', { name: /Ver archivo adjuntado/ });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe(subido);
    expect(screen.getByText(/No es un archivo subido a la plataforma/).textContent).toContain(externo);
  });
});
