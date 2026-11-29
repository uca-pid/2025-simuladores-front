import { restaurarBorrador } from './restaurarBorrador';

const lista = (n, desde = 0) => Array.from({ length: n }, (_, i) => ({ texto: `op${i}`, originalIndex: desde + i }));

describe('restaurarBorrador', () => {
  const preguntas = [
    { id: 1, tipo: 'multiple_choice' },
    { id: 2, tipo: 'multiple_response' },
    { id: 3, tipo: 'matching', correcta: 2 },
    { id: 4, tipo: 'short_answer' },
  ];
  const randomizedOptions = { 0: lista(3), 1: lista(4) };
  const randomizedMatching = { 2: lista(2, 2) }; // 2 conceptos: las respuestas empiezan en el índice 2

  it('convierte el borrador del servidor a las posiciones de la vista', () => {
    const borrador = { 1: 2, 2: [0, 3], 3: [3, 2], 4: 'Paris' };

    expect(restaurarBorrador(borrador, preguntas, randomizedOptions, randomizedMatching)).toEqual({
      1: 2,
      2: [0, 3],
      3: [1, 0],
      4: 'Paris',
    });
  });

  it('en matching deja como hueco el concepto sin conectar', () => {
    const resultado = restaurarBorrador({ 3: [null, 2] }, preguntas, randomizedOptions, randomizedMatching);

    expect(0 in resultado[3]).toBe(false);
    expect(resultado[3][1]).toBe(0);
  });

  it('descarta preguntas que no están en la parte y valores fuera de las opciones', () => {
    expect(restaurarBorrador({ 99: 1, 1: 7 }, preguntas, randomizedOptions, randomizedMatching)).toEqual({});
  });

  it('sin borrador devuelve un objeto vacío', () => {
    expect(restaurarBorrador(null, preguntas, randomizedOptions, randomizedMatching)).toEqual({});
  });
});
