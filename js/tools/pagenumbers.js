import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument, rgb, StandardFonts } = PDFLib;
const formats = new Set(['number', 'slash', 'of']);
const positions = new Set([
  'top-left', 'top-center', 'top-right',
  'bottom-left', 'bottom-center', 'bottom-right'
]);

export default {
  id: 'pagenumbers',
  title: 'Page Numbers',
  desc: 'Add page numbers to all or selected pages, with custom format, starting number, and position.',
  category: 'edit',
  multiple: false,
  accept: 'application/pdf',
  icon: '🔢',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to number.');
    const format = options.numFormat || 'number';
    const position = options.numPos || 'bottom-center';
    const startNumber = Number(options.startNumber ?? 1);
    const marginMm = Number(options.numMargin ?? 7);
    if (!formats.has(format)) throw new Error('Choose a supported page-number format.');
    if (!positions.has(position)) throw new Error('Choose a supported page-number position.');
    if (!Number.isInteger(startNumber) || startNumber < 1 || startNumber > 999999) {
      throw new Error('Starting page number must be an integer from 1 to 999999.');
    }
    if (!Number.isFinite(marginMm) || marginMm < 0 || marginMm > 100) {
      throw new Error('Page-number margin must be between 0 and 100 mm.');
    }

    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const pages = pdf.getPages();
    const indices = options.numPages
      ? parsePageRanges(options.numPages, pages.length)
      : pages.map((_page, index) => index);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const margin = marginMm * 72 / 25.4;

    for (let sequence = 0; sequence < indices.length; sequence += 1) {
      const page = pages[indices[sequence]];
      const number = startNumber + sequence;
      const label = format === 'slash'
        ? `${number} / ${indices.length}`
        : format === 'of'
          ? `Page ${number} of ${indices.length}`
          : `${number}`;
      const fontSize = 12;
      const labelWidth = font.widthOfTextAtSize(label, fontSize);
      if (
        labelWidth + margin * 2 > page.getWidth() ||
        fontSize + margin * 2 > page.getHeight()
      ) {
        throw new Error('Page-number margin is too large for one or more pages.');
      }

      const x = position.endsWith('left')
        ? margin
        : position.endsWith('right')
          ? page.getWidth() - labelWidth - margin
          : (page.getWidth() - labelWidth) / 2;
      const y = position.startsWith('top')
        ? page.getHeight() - margin - fontSize
        : margin;
      page.drawText(label, { x, y, size: fontSize, font, color: rgb(0, 0, 0) });
      onProgress(((sequence + 1) / indices.length) * 90);
    }

    const bytes = await pdf.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Numbered_Document.pdf' };
  }
};
