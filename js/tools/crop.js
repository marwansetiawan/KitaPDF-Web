import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument } = PDFLib;
const pointsPerMillimeter = 72 / 25.4;

export default {
  id: 'crop',
  title: 'Crop PDF',
  desc: 'Preview, adjust, and crop all or selected pages with a visual crop frame.',
  category: 'edit',
  multiple: false,
  accept: 'application/pdf',
  icon: '✂️',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to crop.');
    const uniformMargin = options.margin === undefined ? 10 : Number(options.margin);
    const margins = {
      top: Number(options.topMarginMm ?? uniformMargin),
      right: Number(options.rightMarginMm ?? uniformMargin),
      bottom: Number(options.bottomMarginMm ?? uniformMargin),
      left: Number(options.leftMarginMm ?? uniformMargin)
    };
    if (Object.values(margins).some(margin => !Number.isFinite(margin) || margin < 0 || margin > 500)) {
      throw new Error('Crop margins must be between 0 and 500 mm.');
    }

    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const pages = pdf.getPages();
    const indices = options.cropPages
      ? parsePageRanges(options.cropPages, pages.length)
      : pages.map((_page, index) => index);
    for (let index = 0; index < indices.length; index += 1) {
      const page = pages[indices[index]];
      const box = page.getCropBox();
      const rotation = ((page.getRotation().angle % 360) + 360) % 360;
      let cropMargins;
      if (rotation === 0) {
        cropMargins = margins;
      } else if (rotation === 90) {
        cropMargins = {
          top: margins.right,
          right: margins.bottom,
          bottom: margins.left,
          left: margins.top
        };
      } else if (rotation === 180) {
        cropMargins = {
          top: margins.bottom,
          right: margins.left,
          bottom: margins.top,
          left: margins.right
        };
      } else if (rotation === 270) {
        cropMargins = {
          top: margins.left,
          right: margins.top,
          bottom: margins.right,
          left: margins.bottom
        };
      } else {
        throw new Error(`Page ${indices[index] + 1} has an unsupported rotation.`);
      }
      const cropPoints = Object.fromEntries(
        Object.entries(cropMargins).map(([side, margin]) => [side, margin * pointsPerMillimeter])
      );
      const width = box.width - cropPoints.left - cropPoints.right;
      const height = box.height - cropPoints.top - cropPoints.bottom;
      if (width <= 0 || height <= 0) {
        throw new Error(`Crop margins are too large for page ${indices[index] + 1}.`);
      }
      page.setCropBox(
        box.x + cropPoints.left,
        box.y + cropPoints.bottom,
        width,
        height
      );
      onProgress(((index + 1) / indices.length) * 90);
    }

    const bytes = await pdf.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Cropped_Document.pdf' };
  }
};
