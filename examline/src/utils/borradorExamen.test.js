import { renderHook, act } from '@testing-library/react';
import React from 'react';
import { claveBorradorExamen, borrarBorradoresDeExamen, borrarBorradorLegado } from './borradorExamen';
import { AuthProvider, useAuth } from '../contexts/AuthContext';

describe('borrador del creador de exámenes', () => {
  beforeEach(() => localStorage.clear());

  it('la clave es distinta para cada profesor', () => {
    expect(claveBorradorExamen(1)).not.toBe(claveBorradorExamen(2));
  });

  it('borra los borradores de todos y la clave vieja, sin tocar otras claves', () => {
    localStorage.setItem(claveBorradorExamen(1), '{}');
    localStorage.setItem(claveBorradorExamen(2), '{}');
    localStorage.setItem('examCreatorDraft', '{}');
    localStorage.setItem('otraCosa', 'x');

    borrarBorradoresDeExamen();

    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem('otraCosa')).toBe('x');
  });

  it('borrarBorradorLegado solo borra la clave vieja compartida', () => {
    localStorage.setItem('examCreatorDraft', '{}');
    localStorage.setItem(claveBorradorExamen(1), '{}');

    borrarBorradorLegado();

    expect(localStorage.getItem('examCreatorDraft')).toBeNull();
    expect(localStorage.getItem(claveBorradorExamen(1))).toBe('{}');
  });

  it('al cerrar sesión se borra el borrador', () => {
    localStorage.setItem(claveBorradorExamen(1), '{"titulo":"Parcial"}');
    const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>;
    const { result } = renderHook(() => useAuth(), { wrapper });

    act(() => { result.current.logout(); });

    expect(localStorage.getItem(claveBorradorExamen(1))).toBeNull();
  });
});
