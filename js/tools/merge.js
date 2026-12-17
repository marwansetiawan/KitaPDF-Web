const { PDFDocument } = PDFLib;

export default {
  id: 'merge',
  title: 'Merge PDF',
  desc: 'Combine two or more PDFs in the order you choose.',
  category: 'organize',
  multiple: true,
  accept: 'application/pdf',
  icon: '📑',
  badge: 'Popular',
  async run({ files, onProgress = () => {} }) {
    if (!Array.isArray(files) || files.length < 2) {
      throw new Error('Choose at least two PDF files to merge.');
    }

    const out = await PDFDocument.create();
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      if (!file?.buffer) throw new Error(`Could not read ${file?.name || `PDF ${index + 1}`}.`);
      const source = await PDFDocument.load(file.buffer, { ignoreEncryption: true });
      const pageIndices = source.getPageIndices();
      if (!pageIndices.length) throw new Error(`${file.name || `PDF ${index + 1}`} contains no pages.`);
      const pages = await out.copyPages(source, pageIndices);
      pages.forEach(page => out.addPage(page));
      onProgress(((index + 1) / files.length) * 90);
    }

    const bytes = await out.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Merged_Document.pdf' };
  }
};
