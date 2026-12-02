import { normalizarResultados, resumenPreguntas, notaDelIntento } from './resultadosExamen';

const intentoMixto = {
  puntaje: 46.7,
  puntajesPartes: { 0: 60, 1: 33.3 },
  exam: {
    titulo: 'Info Gral',
    partes: [
      {
        id: 1, tipo: 'multiple_choice',
        preguntas: [
          { id: 10, resultadoAlumno: 'correcta' },
          { id: 11, resultadoAlumno: 'incorrecta' },
          { id: 12, resultadoAlumno: 'sin_responder' },
          { id: 13, resultadoAlumno: 'manual' },
        ],
      },
      { id: 2, tipo: 'programming', lenguajeProgramacion: 'python', preguntas: [] },
    ],
  },
};

describe('normalizarResultados (exámenes con partes)', () => {
  it('junta las preguntas de las partes y marca el examen como mixto', () => {
    const data = normalizarResultados(intentoMixto);

    expect(data.exam.preguntas.map(p => p.id)).toEqual([10, 11, 12, 13]);
    expect(data.exam.tipo).toBe('multiple_choice');
    expect(data.esMixto).toBe(true);
    expect(data.tieneProgramacion).toBe(true);
    expect(data.exam.lenguajeProgramacion).toBe('python');
  });

  it('un examen solo de programación se muestra como de programación', () => {
    const data = normalizarResultados({
      exam: { partes: [{ id: 2, tipo: 'programming', lenguajeProgramacion: 'c', preguntas: [] }] },
    });

    expect(data.exam.tipo).toBe('programming');
    expect(data.esMixto).toBe(false);
    expect(data.exam.lenguajeProgramacion).toBe('c');
  });

  it('deja igual los datos del modelo viejo (sin partes)', () => {
    const viejo = { exam: { tipo: 'multiple_choice', preguntas: [{ id: 1 }] } };
    expect(normalizarResultados(viejo)).toBe(viejo);
  });
});

describe('resumenPreguntas', () => {
  it('cuenta las correctas sobre las auto-corregibles, sin las de corrección manual', () => {
    const { exam } = normalizarResultados(intentoMixto);
    expect(resumenPreguntas(exam.preguntas)).toBe('1 de 3 preguntas correctas');
  });

  it('sin preguntas da 0 de 0', () => {
    expect(resumenPreguntas([])).toBe('0 de 0 preguntas correctas');
  });
});

describe('notaDelIntento', () => {
  const conDesarrollo = (extra) => normalizarResultados({ ...intentoMixto, ...extra });

  it('la nota del profesor reemplaza a la automática', () => {
    expect(notaDelIntento(conDesarrollo({ calificacionManual: 78 })))
      .toEqual({ nota: 78, origen: 'manual', pendiente: false });
  });

  it('una nota manual de 0 también cuenta', () => {
    expect(notaDelIntento(conDesarrollo({ calificacionManual: 0 })).nota).toBe(0);
  });

  it('sin nota manual y con preguntas de desarrollo, la automática queda pendiente', () => {
    expect(notaDelIntento(conDesarrollo({ calificacionManual: null })))
      .toEqual({ nota: 46.7, origen: 'automatica', pendiente: true });
  });

  it('sin preguntas manuales, la automática es la nota final', () => {
    const soloMC = normalizarResultados({
      puntaje: 80,
      exam: { partes: [{ id: 1, tipo: 'multiple_choice', preguntas: [{ id: 1, resultadoAlumno: 'correcta' }] }] },
    });
    expect(notaDelIntento(soloMC)).toEqual({ nota: 80, origen: 'automatica', pendiente: false });
  });
});
