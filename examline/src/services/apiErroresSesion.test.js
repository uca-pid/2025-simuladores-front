import { getExamById } from './api';

const respuesta = (status, body) => ({
  ok: status < 400,
  status,
  url: 'http://localhost:4000/exams/1',
  headers: { get: () => 'application/json' },
  json: async () => body,
});

describe('errores 401/403 de la API', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('token', 'token-viejo');
    localStorage.setItem('user', JSON.stringify({ userId: 1 }));
  });

  it('un 403 de negocio muestra el motivo y el code del back sin renovar la sesión', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      respuesta(403, { error: 'No estás inscrito en esta ventana de examen', code: 'NOT_ENROLLED' })
    );

    await expect(getExamById(1, 2)).rejects.toMatchObject({
      message: 'No estás inscrito en esta ventana de examen',
      code: 'NOT_ENROLLED',
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('token')).toBe('token-viejo');
  });

  it('con el token inválido intenta renovarlo una vez', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce(respuesta(403, { error: 'Token inválido o expirado', code: 'INVALID_TOKEN' }))
      .mockResolvedValueOnce(respuesta(200, { token: 'token-nuevo', user: { userId: 1 } }));

    await expect(getExamById(1, 2)).rejects.toMatchObject({ code: 'SESSION_RENEWED_RETRY' });
    expect(global.fetch.mock.calls[1][0]).toContain('/users/refresh-token');
    expect(localStorage.getItem('token')).toBe('token-nuevo');
  });

  it('si no se puede renovar, cierra la sesión', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce(respuesta(403, { error: 'Token inválido o expirado', code: 'INVALID_TOKEN' }))
      .mockResolvedValueOnce(respuesta(403, { error: 'Token inválido o expirado', code: 'INVALID_TOKEN' }));

    await expect(getExamById(1, 2)).rejects.toMatchObject({ code: 'INVALID_TOKEN' });
    expect(localStorage.getItem('token')).toBeNull();
  });
});
