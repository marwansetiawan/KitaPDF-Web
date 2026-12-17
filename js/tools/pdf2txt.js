import { parsePageRanges } from '../page-ranges.js';
import { getPositionedLines } from './pdf-text-layout.js';

export default {
  id: 'pdf2txt',
  title: 'PDF to Text',
  desc: 'Extract selectable text with line breaks from all or selected pages.',
  category: 'convert-from',
  multiple: false,
  accept: 'application/pdf',
  icon: '📃',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to extract text from.');
    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer.slice(0) }).promise;
    try {
      const indices = options.pages
        ? parsePageRanges(options.pages, pdf.numPages)
        : Array.from({ length: pdf.numPages }, (_page, index) => index);
      const pages = [];
      for (let index = 0; index < indices.length; index += 1) {
        const page = await pdf.getPage(indices[index] + 1);
        const content = await page.getTextContent();
        pages.push(getPositionedLines(content.items).map(line => line.text).join('\n'));
        onProgress(((index + 1) / indices.length) * 90);
        page.cleanup?.();
      }

      const text = pages.join('\n\n');
      if (!text.trim()) throw new Error('No selectable text was found. Run OCR on this scanned PDF first.');
      const bytes = new TextEncoder().encode(text);
      onProgress(100);
      return { bytes, name: 'Extracted_Text.txt' };
    } finally {
      await pdf.destroy();
    }
  }
};
