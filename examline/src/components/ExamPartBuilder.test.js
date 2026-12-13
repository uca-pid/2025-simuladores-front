import React from 'react';
import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import ExamPartBuilder from './ExamPartBuilder';

// Componentes pesados que no hacen falta para este test
jest.mock('@monaco-editor/react', () => () => null);
jest.mock('./QuestionCreator', () => () => <div data-testid="formulario-pregunta" />);
jest.mock('./QuestionBankSelector', () => () => null);
jest.mock('./SaveToBankModal', () => () => null);
jest.mock('../services/api', () => ({}));

const part = {
  localId: 'p1',
  tipo: 'multiple_choice',
  preguntas: [1, 2, 3].map(id => ({ id, tipo: 'multiple_choice', texto: `Pregunta ${id}`, opciones: ['a', 'b'], correcta: 0 })),
  testCases: [],
  referenceFiles: [],
  datasetFiles: [],
};

// jsdom no implementa scrollIntoView (el formulario de edición lo usa al abrirse)
beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

describe('ExamPartBuilder: edición de preguntas', () => {
  it('mientras se edita una pregunta no se puede borrar ni mover otra', () => {
    const onChange = jest.fn();
    render(<ExamPartBuilder part={part} onChange={onChange} showModal={jest.fn()} />);

    // Antes de editar, borrar está habilitado
    expect(screen.getAllByTitle('Eliminar pregunta')[0]).not.toBeDisabled();

    // Abre la edición de la tercera pregunta
    fireEvent.click(screen.getAllByTitle('Editar pregunta')[2]);
    expect(screen.getByTestId('formulario-pregunta')).toBeInTheDocument();

    const borrar = screen.getAllByTitle('Terminá de editar la pregunta abierta para eliminar');
    borrar.forEach(boton => expect(boton).toBeDisabled());
    screen.getAllByTitle('Mover arriba').forEach(boton => expect(boton).toBeDisabled());
    screen.getAllByTitle('Mover abajo').forEach(boton => expect(boton).toBeDisabled());

    fireEvent.click(borrar[0]);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('ExamPartBuilder: puntaje personalizado (#57)', () => {
  it('con el campo de puntos vacío el total sigue siendo un número', () => {
    const conPuntos = {
      ...part,
      puntajePersonalizado: true,
      preguntas: part.preguntas.map((p, i) => ({ ...p, puntos: [1, '', 2][i] })),
    };
    render(<ExamPartBuilder part={conPuntos} onChange={jest.fn()} showModal={jest.fn()} />);

    expect(screen.getByText('3 puntos totales')).toBeInTheDocument();
    expect(screen.queryByText('12 puntos totales')).toBeNull();
  });
});
