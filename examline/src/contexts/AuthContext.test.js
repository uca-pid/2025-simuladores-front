import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { exchangeSEBSession } from '../services/api';

// Token con exp dentro de 2 h, como los del back
const tokenQueVence = () => {
  const payload = btoa(JSON.stringify({ userId: 7, exp: Math.floor(Date.now() / 1000) + 7200 }));
  return `header.${payload}.firma`;
};

const MostrarSesion = () => {
  const { token, user } = useAuth();
  return <div>{token ? `sesión de ${user.userId}` : 'sin sesión'}</div>;
};

describe('AuthContext con el canje de SEB (ticket #73)', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('toma la sesión del canje sin recargar la página', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ token: tokenQueVence(), user: { id: 7, rol: 'student' } }),
    });
    render(<AuthProvider><MostrarSesion /></AuthProvider>);
    expect(await screen.findByText('sin sesión')).toBeTruthy();

    await act(async () => { await exchangeSEBSession('codigo-de-canje'); });

    expect(screen.getByText('sesión de 7')).toBeTruthy();
  });
});
