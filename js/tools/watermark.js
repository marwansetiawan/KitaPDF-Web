import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument, rgb, degrees, StandardFonts } = PDFLib;
const colors = {
  gray: [0.8, 0.8, 0.8],
  black: [0.15, 0.15, 0.15],
  red: [0.8, 0.15, 0.15],
  blue: [0.1, 0.25, 0.75]
};
const positions = new Set(['diagonal', 'center', 'top', 'bottom']);
const angles = new Set([0, 45, 90]);

export default {
  id: 'watermark',
  title: 'Watermark',
  desc: 'Add a customizable text watermark to all pages or selected pages.',
  category: 'edit',
  multiple: false,
  accept: 'application/pdf',
  icon: '💧',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to watermark.');
    const text = String(options.text || 'CONFIDENTIAL').trim();
    const opacity = Number(options.opacity ?? 0.25);
    const size = Number(options.size ?? 50);
    const angle = Number(options.angle ?? (options.position === 'center' ? 0 : 45));
    const position = options.position || 'diagonal';
    const color = colors[options.color || 'gray'];
    if (!text) throw new Error('Enter watermark text.');
    if (text.length > 200) throw new Error('Watermark text must be 200 characters or fewer.');
    if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) {
      throw new Error('Watermark opacity must be between 0 and 1.');
    }
    if (!Number.isFinite(size) || size < 12 || size > 120) {
      throw new Error('Watermark size must be between 12 and 120 points.');
    }
    if (!positions.has(position)) throw new Error('Choose a supported watermark position.');
    if (!angles.has(angle)) throw new Error('Choose a watermark rotation of 0°, 45°, or 90°.');
    if (!color) throw new Error('Choose a supported watermark color.');

    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const pages = pdf.getPages();
    const indices = options.watermarkPages
      ? parsePageRanges(options.watermarkPages, pages.length)
      : pages.map((_page, index) => index);
    const font = await pdf.embedFont(StandardFonts.HelveticaBold);

    for (let index = 0; index < indices.length; index += 1) {
      const page = pages[indices[index]];
      const width = page.getWidth();
      const height = page.getHeight();
      let textWidth;
      try {
        textWidth = font.widthOfTextAtSize(text, size);
      } catch {
        throw new Error('Watermark text contains characters unsupported by the built-in PDF font.');
      }
      const actualSize = textWidth > width - 40
        ? size * ((width - 40) / textWidth)
        : size;
      if (actualSize < 8) throw new Error('Watermark text is too long to fit on this page.');

      const drawWidth = font.widthOfTextAtSize(text, actualSize);
      const y = position === 'top'
        ? height - actualSize - 30
        : position === 'bottom'
          ? 30
          : (height - actualSize) / 2;
      try {
        page.drawText(text, {
          x: (width - drawWidth) / 2,
          y,
          size: actualSize,
          font,
          color: rgb(...color),
          opacity,
          rotate: degrees(angle)
        });
      } catch {
        throw new Error('Watermark text contains characters unsupported by the built-in PDF font.');
      }
      onProgress(((index + 1) / indices.length) * 90);
    }

    const bytes = await pdf.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Watermarked_Document.pdf' };
  }
};
