import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument } = PDFLib;

export default {
  id: 'extract',
  title: 'Extract Pages',
  desc: 'Save selected pages together as one PDF or individually in a ZIP file.',
  category: 'organize',
  multiple: false,
  accept: 'application/pdf',
  icon: '📄',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to extract pages from.');
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const selectedPages = String(options.pages || '').trim() || 'all';
    const indices = [...new Set(parsePageRanges(selectedPages, src.getPageCount()))];
    if (!indices.length) throw new Error('Select at least one page to extract.');

    if (options.extractionMode === 'separate') {
      if (!globalThis.JSZip) throw new Error('The ZIP export engine is unavailable. Restart the app and try again.');
      const zip = new JSZip();
      for (let index = 0; index < indices.length; index += 1) {
        const pageIndex = indices[index];
        const pagePdf = await PDFDocument.create();
        const [page] = await pagePdf.copyPages(src, [pageIndex]);
        pagePdf.addPage(page);
        zip.file(`page-${pageIndex + 1}.pdf`, await pagePdf.save({ useObjectStreams: true }));
        onProgress(((index + 1) / indices.length) * 90);
      }
      const bytes = await zip.generateAsync({ type: 'uint8array' });
      onProgress(100);
      return { bytes, name: 'Extracted_Pages.zip' };
    }

    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, indices);
    pages.forEach(page => out.addPage(page));
    onProgress(90);
    const bytes = await out.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Extracted_Pages.pdf' };
  }
};
