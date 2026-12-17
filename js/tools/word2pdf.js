export default {
  id: 'word2pdf',
  title: 'Word to PDF',
  desc: 'Convert DOCX documents to PDF, retaining text, headings, tables, and images where possible.',
  category: 'convert-to',
  multiple: false,
  accept: '.docx',
  icon: '📝',
  async run({ files, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a DOCX document to convert.');
    if (!globalThis.mammoth?.convertToHtml) throw new Error('The Word conversion engine is unavailable. Restart the app and try again.');
    if (!globalThis.window?.jspdf?.jsPDF) throw new Error('The PDF conversion engine is unavailable. Restart the app and try again.');

    onProgress(10);
    const result = await mammoth.convertToHtml({ arrayBuffer: files[0].buffer });
    if (!result.value?.trim()) throw new Error('This Word document contains no readable content.');

    const container = document.createElement('div');
    container.style.cssText = [
      'position:fixed',
      'left:-10000px',
      'top:0',
      'width:720px',
      'padding:0',
      'margin:0',
      'background:#fff',
      'color:#111',
      'font:11pt/1.45 Arial,sans-serif'
    ].join(';');
    container.innerHTML = result.value;
    for (const image of container.querySelectorAll('img')) {
      if (!image.src.startsWith('data:image/')) {
        image.remove();
      } else {
        image.style.maxWidth = '100%';
        image.style.height = 'auto';
      }
    }
    for (const table of container.querySelectorAll('table')) {
      table.style.borderCollapse = 'collapse';
      table.style.width = '100%';
    }
    for (const cell of container.querySelectorAll('th,td')) {
      cell.style.border = '1px solid #777';
      cell.style.padding = '4px';
    }
    document.body.appendChild(container);

    try {
      const pdf = new window.jspdf.jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });
      onProgress(25);
      await pdf.html(container, {
        x: 10,
        y: 10,
        width: 190,
        windowWidth: 720,
        autoPaging: 'text',
        html2canvas: {
          scale: 1.25,
          backgroundColor: '#ffffff',
          useCORS: false,
          logging: false
        }
      });
      onProgress(90);
      const bytes = pdf.output('arraybuffer');
      onProgress(100);
      return { bytes, name: 'Word_to_PDF.pdf' };
    } finally {
      container.remove();
    }
  }
};
