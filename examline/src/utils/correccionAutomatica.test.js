import { esRespuestaCorrecta, puntosDePregunta, puntosDeTestCase } from './correccionAutomatica';

describe('correccionAutomatica (igual que el back)', () => {
  it('fill_in_blank compara por contenido, no por referencia del array', () => {
    const pregunta = { tipo: 'fill_in_blank', correcta: 2, opciones: ['rojo', 'azul', 'verde'] };
    expect(esRespuestaCorrecta(pregunta, [0, 1])).toBe(true);
    expect(esRespuestaCorrecta(pregunta, [1, 0])).toBe(false);
    expect(esRespuestaCorrecta(pregunta, [0])).toBe(false);
  });

  it('fill_in_blank acepta una opción repetida con el mismo texto', () => {
    const pregunta = { tipo: 'fill_in_blank', correcta: 2, opciones: ['a', 'b', 'a'] };
    expect(esRespuestaCorrecta(pregunta, [2, 1])).toBe(true);
  });

  it('matching: el concepto i va con la opción correcta + i', () => {
    const pregunta = { tipo: 'matching', correcta: 2, opciones: ['Perro', 'Gato', 'Ladra', 'Maúlla'] };
    expect(esRespuestaCorrecta(pregunta, [2, 3])).toBe(true);
    expect(esRespuestaCorrecta(pregunta, [3, 2])).toBe(false);
  });

  it('los demás tipos', () => {
    expect(esRespuestaCorrecta({ tipo: 'multiple_choice', correcta: 1 }, 1)).toBe(true);
    expect(esRespuestaCorrecta({ tipo: 'multiple_response', correctas: [0, 2] }, [2, 0])).toBe(true);
    expect(esRespuestaCorrecta({ tipo: 'short_answer', opciones: ['Paris'] }, ' paris ')).toBe(true);
    expect(esRespuestaCorrecta({ tipo: 'numeric', opciones: ['4', '0.5'] }, '4.4')).toBe(true);
  });

  it('una numérica en blanco no vale 0, como en el back', () => {
    const pregunta = { tipo: 'numeric', opciones: ['0', '0'] };
    expect(esRespuestaCorrecta(pregunta, '')).toBe(false);
    expect(esRespuestaCorrecta(pregunta, '  ')).toBe(false);
    expect(esRespuestaCorrecta(pregunta, null)).toBe(false);
    expect(esRespuestaCorrecta(pregunta, '0')).toBe(true);
    expect(esRespuestaCorrecta(pregunta, 0)).toBe(true);
  });

  it('puntos: 0 o vacío valen 1, como en el back', () => {
    expect(puntosDePregunta({ puntos: 0 })).toBe(1);
    expect(puntosDePregunta({ puntos: 3 })).toBe(3);
    expect(puntosDeTestCase({ puntos: '' })).toBe(1);
    expect(puntosDeTestCase({ puntos: '2' })).toBe(2);
  });
});
