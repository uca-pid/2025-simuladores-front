import { useState, useEffect, useCallback } from 'react';
import { urlHttpSegura } from '../utils/urlSegura';

// SEB se cierra al navegar a la quitURL de su configuración, así que tiene que
// ser la misma. La de la ventana llega en el canje de SEB (#74); si no está,
// se usa la URL de salida por defecto de las ventanas.
const quitUrlDeSEB = () =>
  urlHttpSegura(sessionStorage.getItem('sebQuitUrl')) ||
  process.env.REACT_APP_SEB_QUIT_URL ||
  `${window.location.origin}/`;

/**
 * Hook personalizado para gestionar Safe Exam Browser (SEB)
 * Centraliza la lógica de detección y cierre de SEB
 * 
 * @returns {Object} Estado y funciones relacionadas con SEB
 * @property {boolean} isInSEB - Indica si la aplicación está corriendo en SEB
 * @property {Function} closeSEB - Función para cerrar/redireccionar desde SEB
 * @property {Function} checkSEB - Función para verificar si está en SEB
 */
export const useSEB = () => {
  const [isInSEB, setIsInSEB] = useState(false);

  /**
   * Verifica si la aplicación está ejecutándose en Safe Exam Browser
   * @returns {boolean} true si está en SEB, false en caso contrario
   */
  const checkSEB = useCallback(() => {
    const userAgent = navigator.userAgent || '';
    return (
      userAgent.includes('SEB') ||
      userAgent.includes('SafeExamBrowser') ||
      window.SafeExamBrowser !== undefined
    );
  }, []);

  /**
   * Cierra SEB redireccionando a una URL específica
   * Esta es la forma estándar de "cerrar" SEB después de un examen
   * Primero intenta usar la API nativa de SEB si está disponible
   * @param {string} redirectUrl - URL de salida de SEB (default: la de las ventanas)
   * @returns {Promise<boolean>} true si logró cerrar/redireccionar, false si fue cancelado
   */
  const closeSEB = useCallback(async (redirectUrl = quitUrlDeSEB()) => {
    try {
      console.log('Intentando cerrar SEB y redireccionar a:', redirectUrl);
      
      // Intenta usar la API nativa de SEB para cerrar (si está disponible)
      if (window.SafeExamBrowser?.security?.closeApplication) {
        window.SafeExamBrowser.security.closeApplication();
        return true;
      }
      
      // Si no hay API nativa, redirigir a URL
      window.location.href = redirectUrl;
      return true;
    } catch (error) {
      console.error('Error al redireccionar desde SEB:', error);
      return false;
    }
  }, []);

  /**
   * Intenta cerrar SEB con una confirmación y retorna si tuvo éxito
   * Usa un timeout para detectar si el usuario canceló el cierre
   * @param {string} redirectUrl - URL de salida de SEB (default: la de las ventanas)
   * @returns {Promise<boolean>} true si el usuario confirmó y se cerró, false si canceló
   */
  const tryCloseSEB = useCallback(async (redirectUrl = quitUrlDeSEB()) => {
    try {
      console.log('Intentando cerrar SEB...');
      
      // Verificar si hay API de SEB disponible
      const sebApi = window.SafeExamBrowser?.security?.closeApplication;
      
      if (sebApi) {
        console.log('API de SEB encontrada, intentando cerrar...');
        sebApi();
        // Esperar a ver si se cierra
        await new Promise(resolve => setTimeout(resolve, 3000));
        console.log('SEB no se cerró (timeout), el usuario probablemente canceló');
        return false;
      } else {
        console.log('No hay API de SEB, intentando cerrar por URL...');
        // Si no hay API, intentar cerrar por URL de quit
        window.location.href = redirectUrl;
        return true;
      }
    } catch (error) {
      console.error('Error al cerrar SEB:', error);
      return false;
    }
  }, []);

  /**
   * Detectar SEB al montar el componente
   */
  useEffect(() => {
    const inSEB = checkSEB();
    setIsInSEB(inSEB);
    
    if (inSEB) {
      console.log('Aplicación ejecutándose en Safe Exam Browser');
    }
  }, [checkSEB]);

  return {
    isInSEB,
    closeSEB,
    tryCloseSEB,
    checkSEB
  };
};

export default useSEB;
