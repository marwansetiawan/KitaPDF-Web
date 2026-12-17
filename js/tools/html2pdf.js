const paperSizes = new Set(['a4', 'letter']);
const orientations = new Set(['portrait', 'landscape']);

function sanitizeHtmlContainer(container, html) {
  if (!globalThis.DOMPurify?.sanitize) {
    throw new Error('The HTML sanitization engine is unavailable. Restart the app and try again.');
  }
  container.innerHTML = DOMPurify.sanitize(html, {
    FORBID_TAGS: ['iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'video', 'audio', 'source'],
    FORBID_ATTR: ['srcset', 'background']
  });
  for (const element of container.querySelectorAll('script,iframe,object,embed,link,meta,base,form,video,audio,source')) {
    element.remove();
  }
  for (const style of container.querySelectorAll('style')) {
    if (/@import|url\s*\(/i.test(style.textContent || '')) style.remove();
  }

  for (const element of container.querySelectorAll('*')) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (name.startsWith('on') || name === 'srcset' || name === 'background') {
        element.removeAttribute(attribute.name);
      } else if (name === 'src') {
        if (!/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(value)) {
          element.removeAttribute(attribute.name);
        }
      } else if (name === 'href' || name === 'xlink:href') {
        if (!/^(https?:|mailto:|#)/i.test(value)) element.removeAttribute(attribute.name);
      } else if (name === 'style' && /url\s*\(|@import|expression\s*\(/i.test(value)) {
        element.removeAttribute(attribute.name);
      }
    }
  }
}

export default {
  id: 'html2pdf',
  title: 'HTML to PDF',
  desc: 'Render HTML content as a paginated A4 or US Letter PDF.',
  category: 'convert-to',
  multiple: false,
  accept: '.html',
  directEditor: true,
  icon: '🌐',
  async run({ options = {}, onProgress = () => {} }) {
    const html = String(options.text || '');
    if (!html.trim()) throw new Error('Enter or load HTML content before creating a PDF.');
    if (html.length > 2000000) throw new Error('HTML content must be under 2 MB for reliable rendering.');
    if (!globalThis.window?.jspdf?.jsPDF) throw new Error('The PDF conversion engine is unavailable. Restart the app and try again.');

    const pageSize = options.htmlPageSize || 'a4';
    const orientation = options.htmlOrientation || 'portrait';
    const margin = Number(options.htmlMargin ?? 10);
    if (!paperSizes.has(pageSize)) throw new Error('Choose a supported PDF page size.');
    if (!orientations.has(orientation)) throw new Error('Choose a supported page orientation.');
    if (!Number.isFinite(margin) || margin < 0 || margin > 40) {
      throw new Error('Page margin must be between 0 and 40 mm.');
    }

    const container = document.createElement('div');
    container.style.cssText = 'width:720px;background:#fff;color:#111;font:12pt/1.5 Arial,sans-serif;';
    sanitizeHtmlContainer(container, html);
    document.body.appendChild(container);

    try {
      const pdf = new window.jspdf.jsPDF({
        unit: 'mm',
        format: pageSize,
        orientation,
        compress: true
      });
      onProgress(10);
      await pdf.html(container, {
        margin,
        autoPaging: 'text',
        html2canvas: {
          scale: 1.25,
          backgroundColor: '#ffffff',
          useCORS: false,
          allowTaint: false,
          logging: false
        }
      });
      onProgress(90);
      const bytes = pdf.output('arraybuffer');
      onProgress(100);
      return { bytes, name: 'HTML_to_PDF.pdf' };
    } finally {
      container.remove();
    }
  }
};
