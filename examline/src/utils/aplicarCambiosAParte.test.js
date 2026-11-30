import { aplicarCambiosAParte } from './aplicarCambiosAParte';

describe('aplicarCambiosAParte', () => {
  const partes = [
    { localId: 'a', enunciadoProgramacion: 'viejo', datasetFiles: [] },
    { localId: 'b', enunciadoProgramacion: 'otra parte' },
  ];

  it('una respuesta que llega tarde no pisa lo que se editó mientras tanto', () => {
    // El profesor sube un PDF y, mientras sube, edita el enunciado
    const despuesDeEditar = aplicarCambiosAParte(partes, 'a', { enunciadoProgramacion: 'nuevo' });
    // Llega la respuesta de la subida
    const final = aplicarCambiosAParte(despuesDeEditar, 'a', { enunciadoUrl: 'http://x/enunciado.pdf' });

    expect(final[0]).toMatchObject({ enunciadoProgramacion: 'nuevo', enunciadoUrl: 'http://x/enunciado.pdf' });
    expect(final[1]).toBe(partes[1]);
  });

  it('con una función calcula sobre la parte actual', () => {
    // Mientras subía un dataset, el profesor agregó otro a mano
    const conUno = aplicarCambiosAParte(partes, 'a', { datasetFiles: [{ nombre: 'uno.csv' }] });
    const final = aplicarCambiosAParte(conUno, 'a', prev => ({ datasetFiles: [...prev.datasetFiles, { nombre: 'dos.csv' }] }));

    expect(final[0].datasetFiles.map(f => f.nombre)).toEqual(['uno.csv', 'dos.csv']);
  });
});
