import { parsePageRanges } from '../page-ranges.js';
import { getPositionedLines } from './pdf-text-layout.js';

function formatPageAsMarkdown(lines) {
  if (!lines.length) return '';

  const sortedSizes = lines.map(line => line.fontSize).sort((left, right) => left - right);
  const medianSize = sortedSizes[Math.floor(sortedSizes.length / 2)] || 12;

  return lines.map(({ text, fontSize }) => {
    const trimmed = text.trim();
    if (!trimmed) return '';

    if (/^[•●▪◦‣]\s*/u.test(trimmed)) {
      return `- ${trimmed.replace(/^[•●▪◦‣]\s*/u, '')}`;
    }

    if (/^[-*+]\s+/.test(trimmed) || /^\d+[.)]\s+/.test(trimmed)) {
      return trimmed;
    }

    if (trimmed.length <= 120 && fontSize >= medianSize * 1.65) {
      return `# ${trimmed}`;
    }
    if (trimmed.length <= 120 && fontSize >= medianSize * 1.3) {
      return `## ${trimmed}`;
    }
    return trimmed;
  }).join('\n');
}

export default {
  id: 'pdf2markdown',
  title: 'PDF to Markdown',
  desc: 'Extract text, line breaks, and likely headings into a Markdown file.',
  category: 'convert-from',
  multiple: false,
  accept: 'application/pdf',
  icon: '📑',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to convert to Markdown.');
    const pdf = await pdfjsLib.getDocument({ data: files[0].buffer.slice(0) }).promise;
    try {
      const indices = options.pages
        ? parsePageRanges(options.pages, pdf.numPages)
        : Array.from({ length: pdf.numPages }, (_page, index) => index);
      const pages = [];
      for (let index = 0; index < indices.length; index += 1) {
        const page = await pdf.getPage(indices[index] + 1);
        try {
          const content = await page.getTextContent();
          pages.push(formatPageAsMarkdown(getPositionedLines(content.items)));
        } finally {
          page.cleanup?.();
        }
        onProgress(((index + 1) / indices.length) * 90);
      }

      const markdown = pages.filter(Boolean).join('\n\n---\n\n');
      if (!markdown.trim()) throw new Error('No selectable text was found. Run OCR on this scanned PDF first.');
      const bytes = new TextEncoder().encode(markdown);
      onProgress(100);
      return { bytes, name: 'Result_Markdown.md' };
    } finally {
      await pdf.destroy();
    }
  }
};
