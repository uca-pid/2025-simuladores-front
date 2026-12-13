import React from 'react';
import { render, screen } from '@testing-library/react';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import EnunciadoArchivoViewer from './EnunciadoArchivoViewer';

jest.mock('mammoth', () => ({ __esModule: true, default: { convertToHtml: jest.fn() } }));
jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument: jest.fn() }));
jest.mock('pdfjs-dist/web/pdf_viewer.css', () => ({}));
jest.mock('../utils/pdfWorker', () => ({}));

describe('EnunciadoArchivoViewer con consignas .docx (#51)', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
    mammoth.convertToHtml.mockResolvedValue({
      value: '<p>Consigna</p><p><a href="javascript:alert(document.domain)">enlace</a></p>'
        + '<script>alert(1)</script><img src="x" onerror="alert(2)">',
    });
  });

  it('limpia el HTML de mammoth antes de mostrarlo', async () => {
    const { container } = render(<EnunciadoArchivoViewer url="/uploads/enunciados/consigna.docx" nombre="consigna.docx" />);

    await screen.findByText('Consigna');
    const docx = container.querySelector('.enunciado-archivo-docx');
    expect(screen.getByText('enlace').getAttribute('href')).toBeNull();
    expect(docx.querySelector('script')).toBeNull();
    expect(docx.querySelector('[onerror]')).toBeNull();
    expect(docx.innerHTML).not.toMatch(/javascript:|onerror|<script/i);
  });
});

describe('EnunciadoArchivoViewer con descargas fallidas y PDF (#57)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('con un 404 del .docx muestra un error claro y no se lo pasa a mammoth', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(8) });
    mammoth.convertToHtml.mockRejectedValue(new Error("Can't find end of central directory"));

    render(<EnunciadoArchivoViewer url="/uploads/enunciados/consigna.docx" nombre="consigna.docx" />);

    expect(await screen.findByText('No se pudo mostrar consigna.docx: no se pudo descargar (HTTP 404)')).toBeTruthy();
    expect(mammoth.convertToHtml).not.toHaveBeenCalled();
  });

  it('libera el PDF al desmontar el visor', () => {
    const destroy = jest.fn();
    pdfjsLib.getDocument.mockReturnValue({ promise: new Promise(() => {}), destroy });

    const { unmount } = render(<EnunciadoArchivoViewer url="/uploads/enunciados/consigna.pdf" nombre="consigna.pdf" />);
    expect(pdfjsLib.getDocument).toHaveBeenCalled();
    unmount();

    expect(destroy).toHaveBeenCalled();
  });
});
