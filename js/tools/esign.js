import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument, rgb, StandardFonts } = PDFLib;
const margin = 24;

function getCoordinates(page, width, height, position, xRatio, yTopRatio) {
  const pageWidth = page.getWidth();
  const pageHeight = page.getHeight();
  if (width > pageWidth - margin * 2 || height > pageHeight - margin * 2) {
    throw new Error('Signature is too large for one or more pages.');
  }

  const hasManualX = xRatio !== undefined && xRatio !== '';
  const hasManualY = yTopRatio !== undefined && yTopRatio !== '';
  if (hasManualX || hasManualY) {
    const x = Number(xRatio);
    const yTop = Number(yTopRatio);
    if (!hasManualX || !hasManualY || !Number.isFinite(x) || !Number.isFinite(yTop) || x < 0 || x > 1 || yTop < 0 || yTop > 1) {
      throw new Error('Signature placement is outside the page.');
    }
    return {
      x: x * (pageWidth - width),
      y: (1 - yTop) * (pageHeight - height)
    };
  }
  if (position === 'custom') throw new Error('Drag the signature into position on the page preview.');

  const x = position.endsWith('left')
    ? margin
    : position.endsWith('right')
      ? pageWidth - width - margin
      : (pageWidth - width) / 2;
  const y = position.startsWith('top')
    ? pageHeight - height - margin
    : position === 'center'
      ? (pageHeight - height) / 2
      : margin;
  return { x, y };
}

function decodeDataUrl(dataUrl) {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(base64);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function getTargetPages(pdf, target, pageCount, range) {
  const indices = target === 'all'
    ? pdf.getPageIndices()
    : target === 'first'
      ? [0]
      : target === 'specific'
        ? parsePageRanges(range || '', pageCount)
        : [pageCount - 1];
  return indices.map(index => pdf.getPage(index));
}

export default {
  id: 'esign',
  title: 'E-Sign PDF',
  desc: 'Add a typed, drawn, or image signature to your PDF.',
  category: 'security',
  multiple: false,
  accept: 'application/pdf',
  icon: '✍️',
  badge: 'New',
  async run({ files, options = {} }) {
    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const pageCount = pdf.getPageCount();
    if (pageCount === 0) throw new Error('The PDF has no pages to sign.');

    const target = options.signTarget || 'last';
    const pages = getTargetPages(pdf, target, pageCount, options.signPages);
    if (pages.length === 0) throw new Error('Select at least one page to sign.');

    const position = options.signPosition || 'bottom-right';
    if (!['bottom-right', 'bottom-left', 'bottom-center', 'top-right', 'top-left', 'top-center', 'center', 'custom'].includes(position)) {
      throw new Error('Choose a valid signature position.');
    }
    const mode = options.signatureMode || 'text';
    if (mode === 'text') {
      const signature = (options.signatureText || options.signature || '').trim();
      if (!signature) throw new Error('Enter the signature text.');

      const size = Number(options.signTextSize ?? 24);
      if (!Number.isFinite(size) || size < 8 || size > 200) {
        throw new Error('Signature text size must be between 8 and 200 points.');
      }

      const font = await pdf.embedFont(StandardFonts.HelveticaOblique);
      pages.forEach(page => {
        const width = font.widthOfTextAtSize(signature, size);
        const { x, y } = getCoordinates(page, width, size, position, options.signXRatio, options.signYRatio);
        page.drawText(signature, { x, y, size, font, color: rgb(0, 0, 0.8) });
      });
    } else if (mode === 'draw' || mode === 'image') {
      let signatureImage = options.signatureImage;
      if (typeof signatureImage === 'string') {
        signatureImage = decodeDataUrl(signatureImage);
      } else if (signatureImage && typeof signatureImage.arrayBuffer === 'function') {
        signatureImage = new Uint8Array(await signatureImage.arrayBuffer());
      } else if (signatureImage instanceof ArrayBuffer) {
        signatureImage = new Uint8Array(signatureImage);
      }
      if (!(signatureImage instanceof Uint8Array) || signatureImage.length === 0) {
        throw new Error(mode === 'draw' ? 'Draw a signature first.' : 'Choose a signature image first.');
      }

      const imageType = options.signatureImageType || (mode === 'draw' ? 'image/png' : '');
      const image = imageType === 'image/png'
        ? await pdf.embedPng(signatureImage)
        : imageType === 'image/jpeg'
          ? await pdf.embedJpg(signatureImage)
          : null;
      if (!image) throw new Error('Signature image must be a PNG or JPEG file.');

      const width = Number(options.signImageWidth ?? 160);
      if (!Number.isFinite(width) || width < 24 || width > 500) {
        throw new Error('Image signature width must be between 24 and 500 points.');
      }
      const height = image.height * width / image.width;
      pages.forEach(page => {
        const { x, y } = getCoordinates(page, width, height, position, options.signXRatio, options.signYRatio);
        page.drawImage(image, { x, y, width, height });
      });
    } else {
      throw new Error('Choose a valid signature method.');
    }

    return { bytes: await pdf.save(), name: 'Signed_Document.pdf' };
  }
};
