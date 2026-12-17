import { transformWithQpdf } from './qpdf-runner.js';

export default {
  id: 'repair',
  title: 'Repair PDF',
  desc: 'Rebuild recoverable PDF structure and cross-references without rasterizing pages.',
  category: 'optimize',
  multiple: false,
  accept: 'application/pdf',
  icon: '🛠️',
  async run({ files, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to repair.');
    onProgress(10);
    const bytes = await transformWithQpdf(
      files[0].buffer,
      (inputPath, outputPath) => [
        inputPath,
        '--object-streams=generate',
        '--compression-level=9',
        outputPath
      ],
      'Could not repair this PDF. The file may be encrypted, invalid, or too damaged to recover.'
    );
    onProgress(100);
    return { bytes, name: 'Repaired_Document.pdf' };
  }
};
