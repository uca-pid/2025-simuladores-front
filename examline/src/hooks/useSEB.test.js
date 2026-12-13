import { renderHook, act } from '@testing-library/react';
import { useSEB } from './useSEB';

describe('useSEB: salida de SEB con la quitURL de la ventana (#74)', () => {
  const locationOriginal = window.location;

  beforeEach(() => {
    sessionStorage.clear();
    delete window.location;
    window.location = { href: 'http://localhost/examen', origin: 'http://localhost' };
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    window.location = locationOriginal;
    jest.restoreAllMocks();
  });

  const salir = async (funcion) => {
    const { result } = renderHook(() => useSEB());
    await act(async () => { await result.current[funcion](); });
    return window.location.href;
  };

  it('usa la quitURL guardada en el canje al cerrar SEB', async () => {
    sessionStorage.setItem('sebQuitUrl', 'https://facultad.example/salir');

    expect(await salir('closeSEB')).toBe('https://facultad.example/salir');
    window.location.href = '';
    expect(await salir('tryCloseSEB')).toBe('https://facultad.example/salir');
  });

  it('normaliza la quitURL sin barra final igual que en el .seb', async () => {
    sessionStorage.setItem('sebQuitUrl', 'https://facultad.example');

    expect(await salir('closeSEB')).toBe('https://facultad.example/');
  });

  it('ignora una quitURL guardada que no es http y usa la de por defecto', async () => {
    sessionStorage.setItem('sebQuitUrl', 'javascript:alert(1)');

    expect(await salir('closeSEB')).toBe('http://localhost/');
  });
});
