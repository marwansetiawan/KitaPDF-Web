const resolutions = new Set([100, 150, 200, 300]);
const qualities = new Set([0.75, 0.85, 0.9, 0.95]);
const maxCanvasPixels = 40000000;

export default {
  id: 'pdf2img',
  title: 'PDF to JPG',
  desc: 'Export each PDF page as a JPG image in a ZIP file. Choose resolution and quality.',
  category: 'convert-from',
  multiple: false,
  accept: 'application/pdf',
  icon: '🖼️',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to convert.');
    if (!globalThis.JSZip) throw new Error('The ZIP export engine is unavailable. Restart the app and try again.');

    const dpi = Number(options.resolution || 150);
    const quality = Number(options.quality || 0.9);
    if (!resolutions.has(dpi)) throw new Error('Choose a supported image resolution.');
    if (!qualities.has(quality)) throw new Error('Choose a supported JPG quality.');

    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer.slice(0) }).promise;
    try {
      if (!pdf.numPages) throw new Error('This PDF contains no pages to export.');
      const zip = new JSZip();
      const scale = dpi / 72;
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale });
        const width = Math.ceil(viewport.width);
        const height = Math.ceil(viewport.height);
        if (width * height > maxCanvasPixels) {
          throw new Error(`Page ${pageNumber} is too large at ${dpi} DPI. Choose a lower resolution.`);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        try {
          const context = canvas.getContext('2d', { alpha: false });
          if (!context) throw new Error(`Could not prepare page ${pageNumber} for image export.`);
          await page.render({
            canvasContext: context,
            viewport,
            background: 'rgb(255, 255, 255)'
          }).promise;
          const blob = await new Promise((resolve, reject) => {
            canvas.toBlob(
              result => result ? resolve(result) : reject(new Error(`Could not encode page ${pageNumber} as JPG.`)),
              'image/jpeg',
              quality
            );
          });
          const digits = String(pdf.numPages).length;
          zip.file(`page-${String(pageNumber).padStart(digits, '0')}.jpg`, blob);
        } finally {
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup?.();
        }
        onProgress((pageNumber / pdf.numPages) * 85);
      }

      const bytes = await zip.generateAsync(
        { type: 'uint8array', compression: 'STORE' },
        metadata => onProgress(85 + metadata.percent * 0.15)
      );
      onProgress(100);
      return { bytes, name: 'PDF_to_Images.zip' };
    } finally {
      await pdf.destroy();
    }
  }
};
