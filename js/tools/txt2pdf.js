const paperSizes = {
  a4: [210, 297],
  letter: [215.9, 279.4]
};

export default {
  id: 'txt2pdf',
  title: 'Text to PDF',
  desc: 'Create a paginated PDF from typed text or a plain-text file.',
  category: 'convert-to',
  multiple: false,
  accept: '.txt',
  directEditor: true,
  icon: '📝',
  async run({ options = {}, onProgress = () => {} }) {
    const text = String(options.text || '');
    if (!text.trim()) throw new Error('Enter or load text before creating a PDF.');
    if (!globalThis.window?.jspdf?.jsPDF) throw new Error('The PDF conversion engine is unavailable. Restart the app and try again.');

    const pageSize = options.txtPageSize || 'a4';
    const orientation = options.txtOrientation || 'portrait';
    const fontSize = Number(options.txtFontSize || 12);
    const margin = Number(options.txtMargin ?? 15);
    if (!paperSizes[pageSize]) throw new Error('Choose a supported PDF page size.');
    if (!['portrait', 'landscape'].includes(orientation)) throw new Error('Choose a supported page orientation.');
    if (!Number.isFinite(fontSize) || fontSize < 8 || fontSize > 24) {
      throw new Error('Font size must be between 8 and 24 points.');
    }
    if (!Number.isFinite(margin) || margin < 5 || margin > 40) {
      throw new Error('Page margin must be between 5 and 40 mm.');
    }

    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: pageSize, orientation, compress: true });
    const [shortSide, longSide] = paperSizes[pageSize];
    const pageWidth = orientation === 'landscape' ? longSide : shortSide;
    const pageHeight = orientation === 'landscape' ? shortSide : longSide;
    const maxWidth = pageWidth - margin * 2;
    const bottom = pageHeight - margin;
    const lineHeight = fontSize * 0.352778 * 1.4;
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    let y = margin;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(fontSize);

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
      const segments = lines[lineIndex].split('\f');
      for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex += 1) {
        if (segmentIndex > 0) {
          pdf.addPage();
          y = margin;
        }
        const wrapped = segments[segmentIndex]
          ? pdf.splitTextToSize(segments[segmentIndex], maxWidth)
          : [''];
        for (const line of wrapped) {
          if (y + lineHeight > bottom) {
            pdf.addPage();
            y = margin;
          }
          if (line) pdf.text(line, margin, y);
          y += lineHeight;
        }
      }
      onProgress(((lineIndex + 1) / lines.length) * 90);
    }

    const bytes = pdf.output('arraybuffer');
    onProgress(100);
    return { bytes, name: 'Text_to_PDF.pdf' };
  }
};
