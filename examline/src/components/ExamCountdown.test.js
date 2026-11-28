import React from 'react';
import { render, screen, act } from '@testing-library/react';
import ExamCountdown from './ExamCountdown';

describe('ExamCountdown', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-28T10:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('no muestra nada en ventanas sin tiempo', () => {
    const { container } = render(<ExamCountdown finAt={null} serverNow="2026-11-28T10:00:00Z" />);
    expect(container.innerHTML).toBe('');
  });

  it('muestra el tiempo restante y avisa una vez al llegar a 0', () => {
    const onExpire = jest.fn();
    render(
      <ExamCountdown finAt="2026-11-28T10:01:05Z" serverNow="2026-11-28T10:00:00Z" onExpire={onExpire} />
    );
    expect(screen.getByRole('timer').textContent).toContain('01:05');

    act(() => { jest.advanceTimersByTime(65 * 1000); });
    expect(screen.getByRole('timer').textContent).toContain('Tiempo terminado');

    act(() => { jest.advanceTimersByTime(5 * 1000); });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('corrige la diferencia entre el reloj local y el del servidor', () => {
    // El servidor va 2 minutos adelantado: quedan 3 minutos, no 5
    render(<ExamCountdown finAt="2026-11-28T10:05:00Z" serverNow="2026-11-28T10:02:00Z" />);
    expect(screen.getByRole('timer').textContent).toContain('03:00');
  });

  it('muestra horas cuando queda más de una hora', () => {
    render(<ExamCountdown finAt="2026-11-28T11:30:00Z" serverNow="2026-11-28T10:00:00Z" />);
    expect(screen.getByRole('timer').textContent).toContain('1:30:00');
  });
});
