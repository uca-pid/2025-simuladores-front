const { test, expect } = require('@playwright/test');
const { login, contextoConSesion, crearExamen, crearVentana, inscribir, cerrarVentana } = require('./helpers/api');

const sufijo = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
const NOMBRE = `[E2E] Seguridad ${sufijo}`;

const PREGUNTA_1 = {
  texto: '¿Qué cambia la passphrase opcional de BIP-39?',
  correcta: 'El seed resultante: con otra passphrase se obtiene otra wallet.',
  incorrectas: [
    'Nada: solo protege el dispositivo como un PIN.',
    'Se guarda dentro del checksum del mnemónico.',
  ],
};
const PREGUNTA_2 = {
  texto: '¿Qué le falta al atacante si solo tiene la xpub?',
  correcta: 'La clave privada.',
  incorrectas: ['Nada, con la xpub puede gastar los fondos.', 'El checksum de las direcciones.'],
};
const DESARROLLO = 'Ordená por probabilidad e impacto los hallazgos: XSS en la búsqueda y SSRF en la preview de URLs.';
const RESPUESTA_DESARROLLO = 'SSRF primero (impacto alto); XSS después (probabilidad alta, impacto medio).';

function preguntaMC({ texto, correcta, incorrectas }) {
  return {
    tipo: 'multiple_choice',
    dificultad: 'media',
    texto,
    opciones: [correcta, ...incorrectas],
    correcta: 0,
    puntos: 1,
  };
}

test('examen de dos partes: rendir, habilitar parte 2, corregir y publicar', async ({ browser, request }) => {
  const profesor = await login(request, 'PROFESOR');
  const alumno = await login(request, 'ALUMNO');

  const examen = await crearExamen(request, profesor.token, {
    titulo: NOMBRE,
    ordenAleatorio: false,
    partes: [
      { tipo: 'multiple_choice', orden: 1, preguntas: [preguntaMC(PREGUNTA_1), preguntaMC(PREGUNTA_2)] },
      {
        tipo: 'multiple_choice',
        orden: 2,
        preguntas: [{ tipo: 'essay', dificultad: 'media', texto: DESARROLLO, opciones: [], correcta: null, puntos: 1 }],
      },
    ],
  });
  const ventana = await crearVentana(request, profesor.token, {
    examId: examen.id,
    nombre: NOMBRE,
    modalidad: 'remoto',
    cupoMaximo: 5,
    sinTiempo: true,
    modoAvanceParte: 'manual',
  });
  await inscribir(request, alumno.token, ventana.id);

  const ctxProfesor = await contextoConSesion(browser, profesor);
  const ctxAlumno = await contextoConSesion(browser, alumno);
  const pProfesor = await ctxProfesor.newPage();
  const pAlumno = await ctxAlumno.newPage();

  const irAMisInscripciones = async () => {
    await pAlumno.goto('/student-exam');
    await pAlumno.getByText(/^Mis Inscripciones/).click();
  };
  const tarjetaAlumno = () =>
    pAlumno.locator('.exam-card').filter({ has: pAlumno.getByRole('heading', { name: NOMBRE }) });

  await test.step('el alumno rinde la parte 1', async () => {
    await irAMisInscripciones();
    await tarjetaAlumno().getByRole('button', { name: 'Rendir Examen' }).click();

    await expect(pAlumno.getByText(PREGUNTA_1.texto)).toBeVisible();
    // las opciones vienen mezcladas
    await pAlumno.getByText(PREGUNTA_1.correcta, { exact: true }).click();
    await pAlumno.getByText(PREGUNTA_2.incorrectas[0], { exact: true }).click();
    await expect(pAlumno.getByText('2 / 2 respondidas')).toBeVisible();

    await pAlumno.getByText('Terminar parte 1', { exact: true }).click();
    await pAlumno.getByText('Aceptar', { exact: true }).click();

    await expect(pAlumno.getByText('Esperando al profesor')).toBeVisible();
    await expect(pAlumno).toHaveScreenshot('alumno-esperando-parte-2.png');
  });

  await test.step('el profesor habilita al alumno desde el panel de espera', async () => {
    await pProfesor.goto('/exam-windows');
    // en el medio de la fila está el botón de copiar código
    await pProfesor.getByRole('row').filter({ hasText: NOMBRE }).getByRole('cell').first().click();

    const panel = pProfesor.getByText('Esperando la siguiente parte (1)');
    await expect(panel).toBeVisible();
    const fila = pProfesor.getByRole('row').filter({ hasText: alumno.user.nombre }).filter({ hasText: 'Parte 1' });
    await expect(fila).toContainText('50%');
    await fila.getByRole('checkbox').check();
    await pProfesor.getByRole('button', { name: /Habilitar seleccionados \(1\)/ }).click();
    await expect(fila.getByText('Habilitado')).toBeVisible();
  });

  await test.step('el alumno pasa a la parte 2, escribe el desarrollo y entrega', async () => {
    await pAlumno.getByRole('button', { name: 'Continuar' }).click();
    await expect(pAlumno.getByText(DESARROLLO)).toBeVisible();
    await pAlumno.getByPlaceholder('Escribí tu respuesta aquí...').fill(RESPUESTA_DESARROLLO);

    await pAlumno.getByText('Finalizar Intento', { exact: true }).click();
    await pAlumno.getByText('Aceptar', { exact: true }).click();
    await expect(pAlumno).toHaveURL(/\/student-exam/);
    await pAlumno.getByText(/^Mis Inscripciones/).click();
    await expect(tarjetaAlumno().getByRole('button', { name: 'Examen Completado' })).toBeVisible();
    await expect(tarjetaAlumno().getByText(/Nota:/)).toHaveCount(0);
  });

  await test.step('el profesor corrige el desarrollo y publica', async () => {
    // Las notas sólo se publican con la ventana finalizada (back #86)
    await cerrarVentana(request, profesor.token, ventana.id);
    await pProfesor.goto(`/exam-windows/${ventana.id}/results`);
    await pProfesor.getByText(alumno.user.nombre, { exact: true }).click();

    await expect(pProfesor.getByText(RESPUESTA_DESARROLLO)).toBeVisible();
    await expect(pProfesor.getByText('1 de 2 preguntas correctas')).toBeVisible();

    await pProfesor.getByPlaceholder('Nota manual').fill('70');
    await pProfesor.getByRole('button', { name: 'Guardar Calificación' }).click();
    await expect(pProfesor.getByText('70.0%')).toBeVisible();

    await pProfesor.getByRole('button', { name: /Publicar/ }).click();
    await expect(pProfesor.getByText('Las notas han sido publicadas')).toBeVisible();
    await pProfesor.getByText('Aceptar', { exact: true }).click();
  });

  await test.step('el alumno ve la nota en la tarjeta, sin pantalla de resultados', async () => {
    await irAMisInscripciones();
    const tarjeta = tarjetaAlumno();
    await expect(tarjeta.getByText('Nota: 70')).toBeVisible();
    await expect(tarjeta.getByRole('button', { name: 'Ver resultados' })).toHaveCount(0);
    await expect(tarjeta).toHaveScreenshot('alumno-tarjeta-con-nota.png', {
      mask: [
        tarjeta.getByRole('heading'),
        tarjeta.getByText(/Inscrito:/),
        tarjeta.getByText(/\d{1,2}\/\d{1,2}\/\d{4}/),
        tarjeta.locator('.badge, [class*="badge"]'),
      ],
    });
  });

  await ctxProfesor.close();
  await ctxAlumno.close();
});
