let qpdfPromise;
let outputSequence = 0;

export function getQpdf() {
  if (!qpdfPromise) {
    const factory = globalThis.qpdfWasmFactory;
    if (typeof factory !== 'function') {
      throw new Error('PDF security engine is unavailable. Restart the app and try again.');
    }
    qpdfPromise = Promise.resolve()
      .then(() => factory({ noInitialRun: true, print: () => {}, printErr: () => {} }))
      .catch(error => {
        qpdfPromise = undefined;
        throw error;
      });
  }
  return qpdfPromise;
}

export async function transformWithQpdf(inputBuffer, createArguments, failureMessage) {
  const qpdf = await getQpdf();
  const inputPath = `/kitapdf-input-${++outputSequence}.pdf`;
  const outputPath = `/kitapdf-output-${outputSequence}.pdf`;
  let inputCreated = false;
  let outputCreated = false;

  try {
    qpdf.FS.writeFile(inputPath, new Uint8Array(inputBuffer));
    inputCreated = true;
    const exitCode = qpdf.callMain(createArguments(inputPath, outputPath));
    if (exitCode !== 0 && exitCode !== 3) throw new Error(failureMessage);

    outputCreated = true;
    return qpdf.FS.readFile(outputPath).slice();
  } finally {
    if (outputCreated) qpdf.FS.unlink(outputPath);
    if (inputCreated) qpdf.FS.unlink(inputPath);
  }
}
