import * as pdfjsLib from 'pdfjs-dist';

// Worker propio (bundleado), sin depender de un CDN externo ni del visor
// nativo del navegador (que puede traer extensiones de terceros como
// "Abrir en Acrobat" superpuestas, o controles que navegan fuera de la app).
// Va en su propio módulo porque Jest no entiende import.meta.
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();
