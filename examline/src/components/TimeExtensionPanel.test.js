import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import TimeExtensionPanel from './TimeExtensionPanel';
import { extendExamWindowTime, getExamWindowTime } from '../services/api';

jest.mock('../services/api', () => ({
  extendExamWindowTime: jest.fn(),
  getExamWindowTime: jest.fn(),
}));

const timedWindow = {
  finOriginal: '2026-11-29T12:00:00.000Z',
  finParaTodos: '2026-11-29T12:00:00.000Z',
  minutosGlobales: 0,
  alumnos: [{
    attemptId: 7,
    alumno: { nombre: 'Ana' },
    enLinea: true,
    minutosIndividuales: 0,
    fin: '2026-11-29T12:00:00.000Z',
  }],
  historial: [],
};

describe('TimeExtensionPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getExamWindowTime.mockResolvedValue(timedWindow);
    extendExamWindowTime.mockResolvedValue({ success: true });
  });

  it('extends the whole window without passing the click event as attemptId', async () => {
    render(<TimeExtensionPanel windowId={3} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Dar tiempo' }));

    await waitFor(() => {
      expect(extendExamWindowTime).toHaveBeenCalledWith(3, expect.objectContaining({
        minutos: 10,
        attemptId: null,
      }));
    });
  });

  it('extends only the selected online student from their row', async () => {
    render(<TimeExtensionPanel windowId={3} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Dar 10 minutos extra a Ana' }));

    await waitFor(() => {
      expect(extendExamWindowTime).toHaveBeenCalledWith(3, expect.objectContaining({
        minutos: 10,
        attemptId: 7,
      }));
    });
  });
});

describe('TimeExtensionPanel cuando el alumno elegido entrega (#56)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    getExamWindowTime.mockResolvedValue(timedWindow);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('no pasa solo a "todos": avisa y deshabilita el botón', async () => {
    render(<TimeExtensionPanel windowId={3} />);
    const selector = await screen.findByRole('combobox');
    fireEvent.change(selector, { target: { value: '7' } });

    getExamWindowTime.mockResolvedValue({ ...timedWindow, alumnos: [] });
    await act(async () => {
      jest.advanceTimersByTime(15000);
    });

    expect(screen.getByRole('combobox').value).toBe('7');
    expect(screen.getByRole('alert').textContent).toMatch(/Ana ya entregó/);
    const boton = screen.getByRole('button', { name: 'Dar tiempo' });
    expect(boton.disabled).toBe(true);
    fireEvent.click(boton);
    expect(extendExamWindowTime).not.toHaveBeenCalled();
  });
});
