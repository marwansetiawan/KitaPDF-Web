const { PDFDocument } = PDFLib;

const compressionSettings = {
  medium: { scale: 1.5, quality: 0.75 },
  high: { scale: 1.15, quality: 0.55 }
};

function decodeJpegDataUrl(dataUrl) {
  const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(encoded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function compressScannedPages(buffer, level, onProgress) {
  const settings = compressionSettings[level];
  const source = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;

  try {
    const original = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const originalPages = original.getPages();
    const output = await PDFDocument.create();
    if (source.numPages !== originalPages.length) {
      throw new Error('Could not match PDF pages for safe compression.');
    }
    if (!source.numPages) throw new Error('This PDF contains no pages to compress.');

    for (let index = 0; index < source.numPages; index += 1) {
      const sourcePage = await source.getPage(index + 1);
      const textContent = await sourcePage.getTextContent();
      const hasSearchableText = textContent.items.some(item => item.str?.trim());

      if (hasSearchableText) {
        const [copiedPage] = await output.copyPages(original, [index]);
        output.addPage(copiedPage);
      } else {
        const viewport = sourcePage.getViewport({ scale: settings.scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error(`Could not prepare scanned page ${index + 1} for compression.`);

        await sourcePage.render({
          canvasContext: context,
          viewport,
          background: 'rgb(255, 255, 255)'
        }).promise;

        const width = viewport.width / settings.scale;
        const height = viewport.height / settings.scale;
        const page = output.addPage([width, height]);
        const image = await output.embedJpg(
          decodeJpegDataUrl(canvas.toDataURL('image/jpeg', settings.quality))
        );
        page.drawImage(image, { x: 0, y: 0, width, height });
        canvas.width = 0;
        canvas.height = 0;
      }

      onProgress(((index + 1) / source.numPages) * 90);
    }

    return await output.save({ useObjectStreams: true });
  } finally {
    await source.destroy();
  }
}

export default {
  id: 'compress',
  title: 'Compress PDF',
  desc: 'Reduce PDF size while keeping searchable pages selectable.',
  category: 'optimize',
  multiple: false,
  accept: 'application/pdf',
  icon: '🗜️',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to compress.');
    const level = options.level || 'medium';
    let bytes;

    if (level === 'low') {
      const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
      bytes = await pdf.save({ useObjectStreams: true });
      onProgress(100);
    } else if (compressionSettings[level]) {
      bytes = await compressScannedPages(files[0].buffer, level, onProgress);
      onProgress(100);
    } else {
      throw new Error('Select a valid compression level.');
    }

    return { bytes, name: 'Compressed_Document.pdf' };
  }
};
