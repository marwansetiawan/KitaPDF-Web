const { PDFDocument, PDFName } = PDFLib;

export default {
  id: 'metadata', 
  title: 'Metadata & Sanitize', 
  desc: 'Edit or remove hidden metadata in PDF.', 
  category: 'edit', 
  multiple: false, 
  accept: 'application/pdf', 
  icon: '🏷️',
  async run({ files, options = {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to update or sanitize.');
    const pdf = await PDFDocument.load(files[0].buffer, {
      ignoreEncryption: true,
      updateMetadata: false
    });

    if (options.metaMode === 'sanitize') {
      const infoRef = pdf.context.trailerInfo.Info;
      if (infoRef) {
        const info = pdf.context.lookup(infoRef);
        for (const key of info.keys()) info.delete(key);
        delete pdf.context.trailerInfo.Info;
      }
      pdf.catalog.delete(PDFName.of('Metadata'));
      return { bytes: await pdf.save(), name: 'Sanitized_Document.pdf' };
    }

    pdf.setTitle(options.title || 'KitaPDF Document');
    pdf.setAuthor(options.author || 'Anonymous');
    pdf.setSubject(options.subject || '');
    pdf.setKeywords(
      typeof options.keywords === 'string'
        ? options.keywords.split(',').map(keyword => keyword.trim()).filter(Boolean)
        : []
    );
    pdf.setCreator(options.creator || 'KitaPDF Desktop');
    pdf.setProducer(options.producer || 'KitaPDF Desktop');
    if (options.creationDate) {
      const creationDate = /^\d{4}-\d{2}-\d{2}$/.test(options.creationDate)
        ? new Date(`${options.creationDate}T00:00:00.000Z`)
        : new Date(Number.NaN);
      if (
        !Number.isFinite(creationDate.getTime()) ||
        creationDate.toISOString().slice(0, 10) !== options.creationDate
      ) {
        throw new Error('Enter a valid creation date.');
      }
      pdf.setCreationDate(creationDate);
    }
    return { bytes: await pdf.save(), name: 'Metadata_Updated.pdf' };
  }
};
