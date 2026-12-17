import { transformWithQpdf } from './qpdf-runner.js';

export default {
  id: 'unlock',
  title: 'Unlock PDF',
  desc: 'Remove password encryption from a PDF when you know its password.',
  category: 'security',
  multiple: false,
  accept: 'application/pdf',
  icon: '🔓',
  badge: 'New',
  async run({ files, options = {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to unlock.');
    const password = typeof options.password === 'string' ? options.password : '';
    const bytes = await transformWithQpdf(
      files[0].buffer,
      (inputPath, outputPath) => [
        `--password=${password}`,
        '--decrypt',
        inputPath,
        outputPath
      ],
      'Could not unlock this PDF. Check that the password is correct and the file is valid.'
    );
    return { bytes, name: 'Unlocked_Document.pdf' };
  }
};
