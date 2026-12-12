import React from 'react';
import { render, screen } from '@testing-library/react';
import mammoth from 'mammoth';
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
