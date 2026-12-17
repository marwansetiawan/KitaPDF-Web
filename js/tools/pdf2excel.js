function groupPageRows(items, pageWidth) {
  const positioned = items
    .filter(item => item.str?.trim())
    .map((item, index) => {
      const transform = item.transform || [];
      return {
        text: item.str.trim(),
        x: Number.isFinite(transform[4]) ? transform[4] : 0,
        y: Number.isFinite(transform[5]) ? transform[5] : -index * 12,
        width: Number.isFinite(item.width) ? item.width : 0,
        fontSize: Math.max(6, Number(item.height) || 12)
      };
    })
    .sort((left, right) => right.y - left.y || left.x - right.x);

  const lines = [];
  for (const item of positioned) {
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

  const rows = lines
    .sort((left, right) => right.y - left.y)
    .map(line => {
      line.items.sort((left, right) => left.x - right.x);
      const blocks = [];
      for (const item of line.items) {
        const previous = blocks.at(-1);
        const gap = previous ? item.x - previous.right : 0;
        if (previous && gap <= Math.max(18, item.fontSize * 1.5)) {
          previous.text += `${gap > 1 && !previous.text.endsWith(' ') ? ' ' : ''}${item.text}`;
          previous.right = Math.max(previous.right, item.x + item.width);
        } else {
          blocks.push({ x: item.x, right: item.x + item.width, text: item.text });
        }
      }
      return blocks;
    });

  const alignmentTolerance = Math.max(12, pageWidth * 0.025);
  const columns = [];
  for (const row of rows) {
    for (const block of row) {
      const column = columns.find(anchor => Math.abs(anchor - block.x) <= alignmentTolerance);
      if (column === undefined) columns.push(block.x);
    }
  }
  columns.sort((left, right) => left - right);

  return rows.map(blocks => {
    const cells = Array(columns.length).fill('');
    for (const block of blocks) {
      const columnIndex = columns.reduce((closest, anchor, index) =>
        Math.abs(anchor - block.x) < Math.abs(columns[closest] - block.x) ? index : closest, 0);
      cells[columnIndex] = cells[columnIndex]
        ? `${cells[columnIndex]} ${block.text}`
        : block.text;
    }
    return cells;
  });
}

export default {
  id: 'pdf2excel',
  title: 'PDF to Excel',
  desc: 'Extract text into spreadsheet rows and approximate columns. Scanned PDFs need OCR first.',
  category: 'convert-from',
  multiple: false,
  accept: 'application/pdf',
  icon: '📊',
  async run({ files, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to convert.');
    if (!globalThis.XLSX?.utils) throw new Error('The spreadsheet engine is unavailable. Restart the app and try again.');

    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer.slice(0) }).promise;
    try {
      const workbook = XLSX.utils.book_new();
      let hasText = false;
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        const content = await page.getTextContent();
        const rows = groupPageRows(content.items, viewport.width);
        hasText ||= rows.length > 0;
        XLSX.utils.book_append_sheet(
          workbook,
          XLSX.utils.aoa_to_sheet(rows),
          `Page ${pageNumber}`
        );
        onProgress((pageNumber / pdf.numPages) * 90);
      }

      if (!hasText) {
        throw new Error('No selectable text was found. Run OCR on this scanned PDF before converting it.');
      }
      const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      onProgress(100);
      return { bytes, name: 'PDF_to_Excel.xlsx' };
    } finally {
      await pdf.destroy();
    }
  }
};
