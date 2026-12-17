import { parsePageRanges } from '../page-ranges.js';

const resolutions = new Set([100, 150, 200]);
const maxCanvasPixels = 40000000;
const maxTotalPixels = 200000000;
const maxSlideInches = 56;

export default {
  id: 'pdf2pptx',
  title: 'PDF to PowerPoint',
  desc: 'Convert each PDF page into a full-slide image in a PowerPoint presentation.',
  category: 'convert-from',
  multiple: false,
  accept: 'application/pdf',
  icon: '📊',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to convert to PowerPoint.');
    if (typeof globalThis.PptxGenJS !== 'function') {
      throw new Error('The PowerPoint export engine is unavailable. Restart the app and try again.');
    }

    const dpi = Number(options.presentationResolution || 150);
    if (!resolutions.has(dpi)) throw new Error('Choose a supported PowerPoint image resolution.');

    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer.slice(0) }).promise;
    let firstPage;
    try {
      if (!pdf.numPages) throw new Error('This PDF contains no pages to convert.');

      const pageIndices = options.pages
        ? parsePageRanges(options.pages, pdf.numPages)
        : Array.from({ length: pdf.numPages }, (_page, index) => index);
      const firstPageNumber = pageIndices[0] + 1;
      firstPage = await pdf.getPage(firstPageNumber);
      const firstViewport = firstPage.getViewport({ scale: 1 });
      const slideWidth = firstViewport.width / 72;
      const slideHeight = firstViewport.height / 72;
      if (
        !Number.isFinite(slideWidth) ||
        !Number.isFinite(slideHeight) ||
        slideWidth <= 0 ||
        slideHeight <= 0 ||
        slideWidth > maxSlideInches ||
        slideHeight > maxSlideInches
      ) {
        throw new Error('The first PDF page size is not supported by PowerPoint.');
      }

      const presentation = new globalThis.PptxGenJS();
      presentation.defineLayout({
        name: 'PDF_PAGE',
        width: slideWidth,
        height: slideHeight
      });
      presentation.layout = 'PDF_PAGE';
      presentation.author = 'KitaPDF Desktop';
      presentation.subject = 'PDF pages exported as slide images';
      presentation.title = files[0].name || 'PDF to PowerPoint';

      const scale = dpi / 72;
      let totalPixels = 0;
      for (let index = 0; index < pageIndices.length; index += 1) {
        const pageNumber = pageIndices[index] + 1;
        const page = pageNumber === firstPageNumber ? firstPage : await pdf.getPage(pageNumber);
        let canvas;
        try {
          canvas = document.createElement('canvas');
          const viewport = page.getViewport({ scale });
          const width = Math.ceil(viewport.width);
          const height = Math.ceil(viewport.height);
          const pagePixels = width * height;
          if (
            !Number.isFinite(width) ||
            !Number.isFinite(height) ||
            width <= 0 ||
            height <= 0 ||
            pagePixels > maxCanvasPixels
          ) {
            throw new Error(`Page ${pageNumber} is too large at ${dpi} DPI. Choose a lower resolution.`);
          }
          totalPixels += pagePixels;
          if (totalPixels > maxTotalPixels) {
            throw new Error('This export exceeds the local memory limit. Choose a lower resolution or fewer pages.');
          }

          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext('2d', { alpha: false });
          if (!context) throw new Error(`Could not prepare page ${pageNumber} for PowerPoint export.`);
          await page.render({
            canvasContext: context,
            viewport,
            background: 'rgb(255, 255, 255)'
          }).promise;

          const imageData = canvas.toDataURL('image/jpeg', 0.94);
          const pageWidth = viewport.width / scale / 72;
          const pageHeight = viewport.height / scale / 72;
          const fit = Math.min(slideWidth / pageWidth, slideHeight / pageHeight);
          const imageWidth = pageWidth * fit;
          const imageHeight = pageHeight * fit;
          const slide = presentation.addSlide();
          slide.background = { color: 'FFFFFF' };
          slide.addImage({
            data: imageData,
            x: (slideWidth - imageWidth) / 2,
            y: (slideHeight - imageHeight) / 2,
            w: imageWidth,
            h: imageHeight
          });
        } finally {
          if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
          }
          if (pageNumber !== firstPageNumber) page.cleanup?.();
        }
        onProgress(((index + 1) / pageIndices.length) * 85);
      }

      const bytes = await presentation.write({ outputType: 'uint8array' });
      if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
        throw new Error('PowerPoint export did not produce a valid presentation.');
      }
      onProgress(100);
      return { bytes, name: 'PDF_to_PowerPoint.pptx' };
    } finally {
      firstPage?.cleanup?.();
      await pdf.destroy();
    }
  }
};
