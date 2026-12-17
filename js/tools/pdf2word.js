function getPositionedLines(items) {
  const positionedItems = items
    .filter(item => item.str?.trim())
    .map((item, index) => {
      const transform = item.transform || [];
      return {
        text: item.str,
        x: Number.isFinite(transform[4]) ? transform[4] : 0,
        y: Number.isFinite(transform[5]) ? transform[5] : -index * 12,
        width: Number.isFinite(item.width) ? item.width : 0,
        fontSize: Math.max(6, Number(item.height) || Math.hypot(transform[0] || 0, transform[1] || 0) || 12),
        fontName: item.fontName || ''
      };
    })
    .sort((left, right) => right.y - left.y || left.x - right.x);

  const lines = [];
  for (const item of positionedItems) {
    let line = lines.find(candidate =>
      Math.abs(candidate.y - item.y) <= Math.max(2, Math.min(candidate.fontSize, item.fontSize) * 0.45)
    );
    if (!line) {
      line = { y: item.y, fontSize: item.fontSize, items: [] };
      lines.push(line);
    }
    line.items.push(item);
    line.fontSize = Math.max(line.fontSize, item.fontSize);
  }

  return lines
    .sort((left, right) => right.y - left.y)
    .map(line => {
      line.items.sort((left, right) => left.x - right.x);
      return {
        ...line,
        x: line.items[0]?.x || 0,
        runs: line.items.map((item, index) => {
          const previous = line.items[index - 1];
          const gap = previous ? item.x - (previous.x + previous.width) : 0;
          const prefix = gap > Math.max(1, item.fontSize * 0.2) && !item.text.startsWith(' ') ? ' ' : '';
          return {
            text: `${prefix}${item.text}`,
            size: Math.max(12, Math.round(item.fontSize * 2)),
            bold: /bold|black|demi/i.test(item.fontName),
            italics: /italic|oblique/i.test(item.fontName)
          };
        })
      };
    });
}

export default {
  id: 'pdf2word',
  title: 'PDF to Word',
  desc: 'Convert PDF text to editable Word with page breaks and approximate text positioning.',
  category: 'convert-from',
  multiple: false,
  accept: 'application/pdf',
  icon: '📄',
  badge: 'Popular',
  async run({ files, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to convert.');
    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer.slice(0) }).promise;
    const { Document, Packer, Paragraph, TextRun } = docx;
    const sections = [];

    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        const content = await page.getTextContent();
        const lines = getPositionedLines(content.items);
        const children = lines.length
          ? lines.map((line, index) => {
            const previous = lines[index - 1];
            const verticalGap = previous ? Math.max(0, previous.y - line.y - line.fontSize * 1.2) : 0;
            const runs = line.runs.map(run => new TextRun({
              text: run.text,
              size: run.size,
              bold: run.bold,
              italics: run.italics
            }));
            return new Paragraph({
              children: runs,
              indent: { left: Math.max(0, Math.round((line.x - 36) * 20)) },
              spacing: { before: Math.round(verticalGap * 20), after: 0 }
            });
          })
          : [new Paragraph('')];

        sections.push({
          properties: {
            page: {
              size: {
                width: Math.round(viewport.width * 20),
                height: Math.round(viewport.height * 20)
              },
              margin: { top: 720, right: 720, bottom: 720, left: 720 }
            }
          },
          children
        });
        onProgress((pageNumber / pdf.numPages) * 90);
      }

      const document = new Document({ sections });
      const blob = await Packer.toBlob(document);
      onProgress(100);
      return { bytes: await blob.arrayBuffer(), name: 'PDF_to_Word.docx' };
    } finally {
      await pdf.destroy();
    }
  }
};
