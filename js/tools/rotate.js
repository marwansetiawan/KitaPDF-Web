import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument, degrees } = PDFLib;
const allowedAngles = new Set([90, 180, 270]);

export default {
  id: 'rotate',
  title: 'Rotate PDF',
  desc: 'Rotate all pages or selected pages by 90°, 180°, or 270°.',
  category: 'edit',
  multiple: false,
  accept: 'application/pdf',
  icon: '🔄',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to rotate.');
    const angle = Number(options.angle || 90);
    if (!allowedAngles.has(angle)) throw new Error('Choose a rotation angle of 90°, 180°, or 270°.');

    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const pages = pdf.getPages();
    const indices = options.rotatePages
      ? parsePageRanges(options.rotatePages, pages.length)
      : pages.map((_page, index) => index);
    for (let index = 0; index < indices.length; index += 1) {
      const page = pages[indices[index]];
      const currentAngle = ((page.getRotation().angle % 360) + 360) % 360;
      page.setRotation(degrees((currentAngle + angle) % 360));
      onProgress(((index + 1) / indices.length) * 90);
    }

    const bytes = await pdf.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Rotated_Document.pdf' };
  }
};
