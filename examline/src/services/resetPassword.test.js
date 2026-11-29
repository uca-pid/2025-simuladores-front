import { resetPassword } from './api';
import { hashPassword } from '../utils/password';

describe('resetPassword', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: () => Promise.resolve({ message: 'ok' }),
    });
  });

  it('manda el email (sin espacios) para que el back lo verifique, y lo usa como sal', async () => {
    await resetPassword({ token: 'tok', password: 'Secreta123!', email: ' juan@b.com ' });

    const [url, opciones] = global.fetch.mock.calls[0];
    const body = JSON.parse(opciones.body);
    expect(url).toContain('/users/reset-password/tok');
    expect(body.email).toBe('juan@b.com');
    expect(body.password).toBe(hashPassword('Secreta123!', 'juan@b.com'));
  });
});
