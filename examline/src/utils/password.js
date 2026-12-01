// Las contraseñas ya no se hashean en el cliente: viajan por HTTPS y el back
// guarda bcrypt(password). El SHA-256(password + email) que se calculaba acá
// pasaba a ser la contraseña real y ataba la cuenta al email.

/**
 * Validate password strength
 * @param {string} password - The plain text password to validate
 * @returns {object} - Validation result with isValid boolean and message
 */
export const validatePasswordStrength = (password) => {
  const minLength = 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);

  if (password.length < minLength) {
    return {
      isValid: false,
      message: `La contraseña debe tener al menos ${minLength} caracteres`
    };
  }

  // bcrypt sólo usa los primeros 72 bytes (mismo límite que valida el back)
  if (new TextEncoder().encode(password).length > 72) {
    return {
      isValid: false,
      message: 'La contraseña no puede superar los 72 bytes'
    };
  }

  if (!hasUpperCase) {
    return {
      isValid: false,
      message: 'La contraseña debe contener al menos una letra mayúscula'
    };
  }

  if (!hasLowerCase) {
    return {
      isValid: false,
      message: 'La contraseña debe contener al menos una letra minúscula'
    };
  }

  if (!hasNumbers) {
    return {
      isValid: false,
      message: 'La contraseña debe contener al menos un número'
    };
  }

  if (!hasSpecialChar) {
    return {
      isValid: false,
      message: 'La contraseña debe contener al menos un carácter especial'
    };
  }

  return {
    isValid: true,
    message: 'Contraseña segura'
  };
};