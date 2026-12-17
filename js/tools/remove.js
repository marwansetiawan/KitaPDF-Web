import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument } = PDFLib;

export default {
  id: 'remove',
  title: 'Remove Pages',
  desc: 'Delete selected pages and preserve the remaining page order.',
  category: 'organize',
  multiple: false,
  accept: 'application/pdf',
  icon: '🗑️',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to remove pages from.');
    const selection = String(options.pages || '').trim();
    if (!selection) throw new Error('Enter the pages to remove, for example 2-3, 5.');

    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const indicesToRemove = new Set(parsePageRanges(selection, src.getPageCount()));
    const validIndices = src.getPageIndices().filter(index => !indicesToRemove.has(index));
    if (!validIndices.length) throw new Error('You cannot remove all pages.');

    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, validIndices);
    pages.forEach(page => out.addPage(page));
    onProgress(90);
    const bytes = await out.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Pages_Removed.pdf' };
  }
};
