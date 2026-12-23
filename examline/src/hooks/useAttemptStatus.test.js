import { renderHook, act } from '@testing-library/react';
import { useAttemptStatus } from './useAttemptStatus';
import { getAttemptStatus } from '../services/api';

jest.mock('../services/api', () => ({
  getAttemptStatus: jest.fn(),
}));

describe('useAttemptStatus', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    getAttemptStatus.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('no lanza otra consulta mientras la anterior sigue esperando al servidor', async () => {
    let responder;
    getAttemptStatus.mockImplementation(() => new Promise(resolve => { responder = resolve; }));

    renderHook(() => useAttemptStatus(5, { intervalMs: 1000 }));
    await act(async () => { jest.advanceTimersByTime(5000); });

    expect(getAttemptStatus).toHaveBeenCalledTimes(1);

    await act(async () => { responder({ estado: 'en_progreso' }); });
    await act(async () => { jest.advanceTimersByTime(1000); });

    expect(getAttemptStatus).toHaveBeenCalledTimes(2);
  });
});
