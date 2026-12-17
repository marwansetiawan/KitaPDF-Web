const { PDFDocument } = PDFLib;
const pageSizes = {
  a4: [595.28, 841.89],
  letter: [612, 792]
};

function getPageSize(image, options) {
  const pageSize = options.pageSize || 'a4';
  if (pageSize === 'image') return [image.width, image.height];
  if (!pageSizes[pageSize]) throw new Error('Choose a supported PDF page size.');
  const [shortSide, longSide] = pageSizes[pageSize];
  const orientation = options.orientation || 'auto';
  if (!['auto', 'portrait', 'landscape'].includes(orientation)) {
    throw new Error('Choose a supported page orientation.');
  }
  const landscape = orientation === 'landscape' ||
    (orientation === 'auto' && image.width > image.height);
  return landscape ? [longSide, shortSide] : [shortSide, longSide];
}

async function embedImage(pdf, file) {
  if (!file?.buffer) throw new Error('One of the selected images could not be read.');
  if (file.type === 'image/png') return pdf.embedPng(file.buffer);
  if (file.type === 'image/jpeg') return pdf.embedJpg(file.buffer);

  if (typeof createImageBitmap !== 'function') {
    throw new Error(`This app cannot convert ${file.name || 'one image'} to PDF. Try PNG or JPEG.`);
  }
  let bitmap;
  const canvas = document.createElement('canvas');
  try {
    bitmap = await createImageBitmap(new Blob([file.buffer], { type: file.type }));
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare an image for PDF conversion.');
    context.drawImage(bitmap, 0, 0);
    const png = await new Promise((resolve, reject) => {
      canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error('Could not convert an image to PDF.')),
        'image/png'
      );
    });
    return await pdf.embedPng(await png.arrayBuffer());
  } finally {
    bitmap?.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

export default {
  id: 'img2pdf',
  title: 'JPG to PDF',
  desc: 'Convert JPG, PNG, and WebP images into a PDF with page size, orientation, and margin options.',
  category: 'convert-to',
  multiple: true,
  accept: 'image/*',
  icon: '🖼️',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.length) throw new Error('Choose at least one image to convert.');
    const marginMm = Number(options.margin ?? 0);
    const fit = options.fit || 'contain';
    if (!Number.isFinite(marginMm) || marginMm < 0 || marginMm > 50) {
      throw new Error('Choose a margin between 0 and 50 mm.');
    }
    if (!['contain', 'cover'].includes(fit)) throw new Error('Choose a supported image fit mode.');

    const pdf = await PDFDocument.create();
    for (let index = 0; index < files.length; index += 1) {
      const image = await embedImage(pdf, files[index]);
      const [pageWidth, pageHeight] = getPageSize(image, options);
      const margin = marginMm * 72 / 25.4;
      const availableWidth = pageWidth - margin * 2;
      const availableHeight = pageHeight - margin * 2;
      if (availableWidth <= 0 || availableHeight <= 0) {
        throw new Error('The selected margin is too large for the chosen page size.');
      }

      const scale = fit === 'cover'
        ? Math.max(availableWidth / image.width, availableHeight / image.height)
        : Math.min(availableWidth / image.width, availableHeight / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      const page = pdf.addPage([pageWidth, pageHeight]);
      page.drawImage(image, {
        x: (pageWidth - width) / 2,
        y: (pageHeight - height) / 2,
        width,
        height
      });
      onProgress(((index + 1) / files.length) * 90);
    }

    const bytes = await pdf.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Images_to_PDF.pdf' };
  }
};
