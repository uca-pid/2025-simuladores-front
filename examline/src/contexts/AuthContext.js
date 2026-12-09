import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { API_BASE_URL } from '../config/backend';
import { SESION_ACTUALIZADA } from '../services/api';
import { borrarBorradoresDeExamen } from '../utils/borradorExamen';

const AuthContext = createContext(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load token and user data from localStorage on app start
  useEffect(() => {
    const loadStoredAuth = async () => {
      const savedToken = localStorage.getItem('token');
      const savedUser = localStorage.getItem('user');

      if (savedToken && savedUser) {
        try {
          const userData = JSON.parse(savedUser);
          
          // Validate token by checking if it's expired
          const tokenPayload = JSON.parse(atob(savedToken.split('.')[1]));
          const now = Date.now() / 1000;
          
          if (tokenPayload.exp && tokenPayload.exp < now) {
            // Token expired, clear everything
            console.log('Token expirado detectado al cargar, limpiando...');
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            setToken(null);
            setUser(null);
          } else {
            // Token still valid
            setToken(savedToken);
            setUser(userData);
          }
        } catch (error) {
          console.error('Error parsing saved user data:', error);
          setToken(null);
          setUser(null);
          localStorage.removeItem('token');
          localStorage.removeItem('user');
        }
      }
      
      setIsLoading(false);
    };

    loadStoredAuth();
  }, []); // Remove dependency to avoid circular calls

  // El canje de SEB y la renovación de api.js guardan la sesión fuera del
  // contexto: se vuelve a leer para que se arme el timer de renovación (ticket #73)
  useEffect(() => {
    const leerSesionGuardada = () => {
      const savedToken = localStorage.getItem('token');
      const savedUser = localStorage.getItem('user');
      if (!savedToken || !savedUser) return;
      try {
        setUser(JSON.parse(savedUser));
        setToken(savedToken);
      } catch (error) {
        console.error('Error leyendo la sesión guardada:', error);
      }
    };
    window.addEventListener(SESION_ACTUALIZADA, leerSesionGuardada);
    return () => window.removeEventListener(SESION_ACTUALIZADA, leerSesionGuardada);
  }, []);

  const login = useCallback((newToken, userData) => {
    setToken(newToken);
    setUser(userData);
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(userData));
    
    // Remove old localStorage keys if they exist
    localStorage.removeItem('name');
    localStorage.removeItem('userId');
    localStorage.removeItem('rol');
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    // El borrador del creador de exámenes tiene respuestas y soluciones: en una
    // PC compartida no puede quedar para el siguiente que use el navegador
    borrarBorradoresDeExamen();
    // Also remove old localStorage keys
    localStorage.removeItem('name');
    localStorage.removeItem('userId');
    localStorage.removeItem('rol');
  }, []);

  const doRefreshToken = useCallback(async (currentToken) => {
    if (!currentToken) return false;

    try {
      const response = await fetch(`${API_BASE_URL}/users/refresh-token`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${currentToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        login(data.token, data.user);
        return true;
      }

      if (response.status === 401 || response.status === 403) {
        // El token es inválido o expiró de verdad: ahí sí hay que cerrar sesión.
        logout();
        return false;
      }

      // Error del servidor (5xx) con el token todavía vigente: no cerrar la
      // sesión por esto, puede ser transitorio (y antes un bug de backend acá
      // deslogueaba a todo alumno a mitad de examen). Se reintenta más abajo.
      console.error('No se pudo renovar el token (status ' + response.status + '), no se cierra sesión');
      return false;
    } catch (error) {
      // Error de red: tampoco cerrar sesión, puede ser algo transitorio.
      console.error('Error de red renovando el token, no se cierra sesión:', error);
      return false;
    }
  }, [login, logout]);

  const refreshToken = useCallback(async () => {
    return doRefreshToken(token);
  }, [token, doRefreshToken]);

  // Set up automatic token refresh
  useEffect(() => {
    if (!token) return;

    try {
      const tokenPayload = JSON.parse(atob(token.split('.')[1]));
      const expirationTime = tokenPayload.exp * 1000; // Convert to milliseconds
      const now = Date.now();
      const timeUntilExpiry = expirationTime - now;
      
      // Refresh token 5 minutes before expiry
      const refreshTime = Math.max(timeUntilExpiry - 5 * 60 * 1000, 60 * 1000); // At least 1 minute

      let retryTimer;
      const refreshTimer = setTimeout(async () => {
        const renewed = await refreshToken();
        // Si no se renovó pero tampoco se cerró sesión (error transitorio,
        // no 401/403), reintentar pronto en vez de esperar sin más al
        // próximo vencimiento.
        if (!renewed && localStorage.getItem('token')) {
          retryTimer = setTimeout(() => {
            refreshToken();
          }, 30 * 1000);
        }
      }, refreshTime);

      return () => {
        clearTimeout(refreshTimer);
        clearTimeout(retryTimer);
      };
    } catch (error) {
      console.error('Error setting up token refresh:', error);
    }
  }, [token, refreshToken]); // Agregar refreshToken a las dependencias

  const value = {
    user,
    token,
    login,
    logout,
    isAuthenticated: !!user && !!token,
    isLoading,
    refreshToken,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};