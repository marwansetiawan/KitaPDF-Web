const { PDFDocument, StandardFonts, rgb } = PDFLib;
const renderScale = 2;

function decodeJpegDataUrl(dataUrl) {
  const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(encoded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function makeSearchableText(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\x20-\x7E]/g, '?');
}

export default {
  id: 'ocr',
  title: 'OCR PDF',
  desc: 'Make scanned PDFs searchable while preserving their page appearance.',
  category: 'optimize',
  multiple: false,
  accept: 'application/pdf',
  icon: '🔍',
  badge: 'New',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to run OCR.');
    if (!globalThis.Tesseract) throw new Error('The local OCR engine is unavailable. Restart the app and try again.');

    const source = await pdfjsLib.getDocument({ data: files[0].buffer.slice(0) }).promise;
    try {
      if (!source.numPages) throw new Error('This PDF contains no pages to recognize.');
      const output = await PDFDocument.create();
      const font = await output.embedFont(StandardFonts.Helvetica);
      for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber += 1) {
        const sourcePage = await source.getPage(pageNumber);
        const viewport = sourcePage.getViewport({ scale: renderScale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error(`Could not prepare page ${pageNumber} for OCR.`);

        await sourcePage.render({ canvasContext: context, viewport, background: 'rgb(255, 255, 255)' }).promise;
        const { data } = await Tesseract.recognize(canvas, options.ocrLang || 'eng', {
          logger: message => {
            if (message.status === 'recognizing text') {
              onProgress(((pageNumber - 1 + message.progress) / source.numPages) * 90);
            }
          }
        });

        const pageWidth = viewport.width / renderScale;
        const pageHeight = viewport.height / renderScale;
        const outputPage = output.addPage([pageWidth, pageHeight]);
        const background = await output.embedJpg(
          decodeJpegDataUrl(canvas.toDataURL('image/jpeg', 0.9))
        );
        outputPage.drawImage(background, { x: 0, y: 0, width: pageWidth, height: pageHeight });

        for (const word of data.words || []) {
          const text = makeSearchableText(word.text).trim();
          const bounds = word.bbox;
          if (!text || !bounds || word.confidence < 15) continue;

          const width = Math.max(1, (bounds.x1 - bounds.x0) / renderScale);
          const height = Math.max(3, (bounds.y1 - bounds.y0) / renderScale);
          outputPage.drawText(text, {
            x: Math.max(0, bounds.x0 / renderScale),
            y: Math.max(0, pageHeight - bounds.y1 / renderScale),
            size: height,
            maxWidth: width,
            font,
            color: rgb(0, 0, 0),
            opacity: 0
          });
        }

        canvas.width = 0;
        canvas.height = 0;
        onProgress((pageNumber / source.numPages) * 90);
      }

      onProgress(95);
      const bytes = await output.save({ useObjectStreams: true });
      onProgress(100);
      return { bytes, name: 'Searchable_OCR.pdf' };
    } finally {
      await source.destroy();
    }
  }
};
