import { checkExamAttempt, createSEBDownload, exchangeSEBSession, getExamAttemptResults, getExamById, getMoodleCourseAssignments, sendAttemptHeartbeat } from './api';

describe('exchangeSEBSession', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({
        token: 'seb-session-token',
        user: { id: 7, rol: 'student' },
      }),
    });
  });

  describe('SEB launcher requests', () => {
    beforeEach(() => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({ sebUrl: 'seb://localhost/exam.seb', fileUrl: 'http://localhost/exam.seb' }),
      });
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('shares an in-flight .seb generation request for the same exam window', async () => {
      const [first, second] = await Promise.all([
        createSEBDownload(3, 8, 'student-token'),
        createSEBDownload(3, 8, 'student-token'),
      ]);

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(first).toEqual(second);
    });

    it('surfaces backend authorization errors when the .seb file cannot be generated', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 403,
        headers: { get: () => 'application/json' },
        json: async () => ({ error: 'No estás inscrito en esta ventana' }),
      });

      await expect(createSEBDownload(91, 5, 'expired-token')).rejects.toMatchObject({
        message: 'No estás inscrito en esta ventana',
        status: 403,
      });
    });

    it('does not reuse cached attempt status', async () => {
      await checkExamAttempt(3, 8);

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/exam-attempts/check/3?windowId=8'),
        expect.objectContaining({ cache: 'no-store' })
      );
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shares an in-flight exchange for the same one-time code', async () => {
    const [first, second] = await Promise.all([
      exchangeSEBSession('one-time-code'),
      exchangeSEBSession('one-time-code'),
    ]);

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
    expect(localStorage.getItem('token')).toBe('seb-session-token');
    expect(JSON.parse(localStorage.getItem('user'))).toEqual({ id: 7, rol: 'student' });
  });

  it('records the failing exam-flow stage and HTTP status', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      url: 'http://localhost:4000/exam-attempts/check/3?windowId=8',
      headers: { get: () => 'application/json' },
      json: async () => ({ error: 'Acceso denegado' }),
    });

    await expect(checkExamAttempt(3, 8)).rejects.toThrow('Acceso denegado');

    expect(JSON.parse(sessionStorage.getItem('sebExamDiagnostic'))).toMatchObject({
      stage: 'Verificación del intento',
      path: '/exam-attempts/check/:id',
      status: 403,
      message: 'Acceso denegado',
    });
  });

  it('sends an authenticated heartbeat for an active exam attempt', async () => {
    localStorage.setItem('token', 'student-token');

    await sendAttemptHeartbeat(12);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/exam-attempts/12/heartbeat'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer student-token' }),
      })
    );
  });

  it('exchanges the SEB session before loading an exam and attaches its token', async () => {
    window.history.replaceState({}, '', '/programming-exam/1?windowId=8&sebExchange=one-time-code');
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          token: 'seb-session-token',
          user: { id: 7, rol: 'student' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({ id: 1, partes: [] }),
      });

    await getExamById(1, 8);

    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/exam-start/exchange'),
      expect.any(Object)
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/exams/1?windowId=8'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer seb-session-token' }),
      })
    );
    expect(new URLSearchParams(window.location.search).has('sebExchange')).toBe(false);
  });

  it('exchanges the SEB session before loading attempt results and attaches its token', async () => {
    window.history.replaceState({}, '', '/exam-results/12?sebExchange=one-time-code');
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          token: 'seb-session-token',
          user: { id: 7, rol: 'student' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({ id: 12, puntaje: 80 }),
      });

    await getExamAttemptResults(12);

    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/exam-start/exchange'),
      expect.any(Object)
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/exam-attempts/12/results'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer seb-session-token' }),
      })
    );
  });

  it('sends Moodle credentials in the request body rather than the URL', async () => {
    await getMoodleCourseAssignments(4, 'https://moodle.example.org', 'moodle-secret');

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/moodle\/courses\/4\/assignments$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          moodleUrl: 'https://moodle.example.org',
          moodleToken: 'moodle-secret',
        }),
      })
    );
    expect(global.fetch.mock.calls[0][0]).not.toContain('moodle-secret');
  });

  it('exchanges the SEB session from the path when SEB omits query parameters', async () => {
    const exchangeCode = 'a'.repeat(64);
    window.history.replaceState({}, '', `/programming-exam/1/seb/8/${exchangeCode}`);
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          token: 'seb-session-token',
          user: { id: 7, rol: 'student' },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({ id: 1, partes: [] }),
      });

    await getExamById(1, 8);

    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/exam-start/exchange'),
      expect.objectContaining({
        body: JSON.stringify({ code: exchangeCode }),
      })
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/exams/1?windowId=8'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer seb-session-token' }),
      })
    );
    expect(window.location.pathname).toBe('/programming-exam/1');
  });
});
