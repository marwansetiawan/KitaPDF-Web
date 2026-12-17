import { transformWithQpdf } from './qpdf-runner.js';

function createOwnerPassword() {
  const randomBytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
  return Array.from(randomBytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export default {
  id: 'protect',
  title: 'Protect PDF',
  desc: 'Encrypt your PDF with a password using AES-256.',
  category: 'security',
  multiple: false,
  accept: 'application/pdf',
  icon: '🔒',
  badge: 'New',
  async run({ files, options = {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to protect.');
    const password = options.password;
    if (typeof password !== 'string' || password.trim().length === 0) {
      throw new Error('Enter a password to protect the PDF.');
    }

    const bytes = await transformWithQpdf(
      files[0].buffer,
      (inputPath, outputPath) => [
        '--encrypt',
        password,
        createOwnerPassword(),
        '256',
        '--',
        inputPath,
        outputPath
      ],
      'Could not protect this PDF. Check that the input file is valid and not already password-protected.'
    );
    return { bytes, name: 'Protected_Document.pdf' };
  }
};
