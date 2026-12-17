function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
}

function tokenize(text) {
  return text.match(/\S+|\s+/g) || [];
}

function diffText(before, after) {
  const left = tokenize(before);
  const right = tokenize(after);
  if (left.length * right.length > 250000) {
    let prefix = 0;
    while (prefix < left.length && prefix < right.length && left[prefix] === right[prefix]) prefix += 1;
    let suffix = 0;
    while (
      suffix < left.length - prefix &&
      suffix < right.length - prefix &&
      left[left.length - 1 - suffix] === right[right.length - 1 - suffix]
    ) suffix += 1;
    return {
      left: [
        { type: 'same', text: left.slice(0, prefix).join('') },
        { type: 'removed', text: left.slice(prefix, left.length - suffix).join('') },
        { type: 'same', text: suffix ? left.slice(left.length - suffix).join('') : '' }
      ],
      right: [
        { type: 'same', text: right.slice(0, prefix).join('') },
        { type: 'added', text: right.slice(prefix, right.length - suffix).join('') },
        { type: 'same', text: suffix ? right.slice(right.length - suffix).join('') : '' }
      ]
    };
  }

  const columns = right.length + 1;
  const table = new Uint32Array((left.length + 1) * columns);
  for (let leftIndex = left.length - 1; leftIndex >= 0; leftIndex -= 1) {
    for (let rightIndex = right.length - 1; rightIndex >= 0; rightIndex -= 1) {
      const cell = leftIndex * columns + rightIndex;
      table[cell] = left[leftIndex] === right[rightIndex]
        ? table[(leftIndex + 1) * columns + rightIndex + 1] + 1
        : Math.max(table[(leftIndex + 1) * columns + rightIndex], table[leftIndex * columns + rightIndex + 1]);
    }
  }

  const leftOps = [];
  const rightOps = [];
  let leftIndex = 0;
  let rightIndex = 0;
  while (leftIndex < left.length || rightIndex < right.length) {
    if (leftIndex < left.length && rightIndex < right.length && left[leftIndex] === right[rightIndex]) {
      leftOps.push({ type: 'same', text: left[leftIndex] });
      rightOps.push({ type: 'same', text: right[rightIndex] });
      leftIndex += 1;
      rightIndex += 1;
    } else if (
      leftIndex < left.length &&
      (rightIndex >= right.length ||
        table[(leftIndex + 1) * columns + rightIndex] >= table[leftIndex * columns + rightIndex + 1])
    ) {
      leftOps.push({ type: 'removed', text: left[leftIndex] });
      leftIndex += 1;
    } else {
      rightOps.push({ type: 'added', text: right[rightIndex] });
      rightIndex += 1;
    }
  }

  const compact = operations => operations.reduce((segments, operation) => {
    const previous = segments.at(-1);
    if (previous?.type === operation.type) previous.text += operation.text;
    else segments.push({ ...operation });
    return segments;
  }, []);
  return { left: compact(leftOps), right: compact(rightOps) };
}

function renderSegments(segments) {
  return segments.map(segment => {
    const text = escapeHtml(segment.text);
    if (segment.type === 'removed') return `<del>${text}</del>`;
    if (segment.type === 'added') return `<ins>${text}</ins>`;
    return text;
  }).join('');
}

function countWords(segments, type) {
  return segments
    .filter(segment => segment.type === type)
    .flatMap(segment => segment.text.match(/[\p{L}\p{N}]+/gu) || [])
    .length;
}

async function extractPdfPages(buffer) {
  const pdf = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
  try {
    const pages = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => item.str || '').join(' ').replace(/\s+/g, ' ').trim());
    }
    return pages;
  } finally {
    await pdf.destroy();
  }
}

export default {
  id: 'compare',
  title: 'Compare PDF',
  desc: 'Review page-by-page text changes in a side-by-side report.',
  category: 'security',
  multiple: true,
  accept: 'application/pdf',
  icon: '⚖️',
  badge: 'New',
  async run({ files, onProgress = () => {} }) {
    if (files.length !== 2) throw new Error('Upload exactly two PDFs: the original first, then the revised version.');
    const [originalPages, revisedPages] = await Promise.all([
      extractPdfPages(files[0].buffer),
      extractPdfPages(files[1].buffer)
    ]);
    const pageCount = Math.max(originalPages.length, revisedPages.length);
    let changedPages = 0;
    let addedWords = 0;
    let removedWords = 0;
    const pages = [];

    for (let index = 0; index < pageCount; index += 1) {
      const originalText = originalPages[index] || '';
      const revisedText = revisedPages[index] || '';
      const diff = diffText(originalText, revisedText);
      const hasChanges = originalText !== revisedText;
      if (hasChanges) {
        changedPages += 1;
        addedWords += countWords(diff.right, 'added');
        removedWords += countWords(diff.left, 'removed');
      }

      pages.push(`
        <section class="page${hasChanges ? ' changed' : ''}">
          <h2>Page ${index + 1}${hasChanges ? ' — changes found' : ' — no text changes'}</h2>
          <div class="columns">
            <article><h3>Original · ${escapeHtml(files[0].name || 'Original PDF')}</h3><pre>${renderSegments(diff.left) || '<span class="empty">No text on this page.</span>'}</pre></article>
            <article><h3>Revised · ${escapeHtml(files[1].name || 'Revised PDF')}</h3><pre>${renderSegments(diff.right) || '<span class="empty">No text on this page.</span>'}</pre></article>
          </div>
        </section>`);
      onProgress(((index + 1) / pageCount) * 100);
    }

    const report = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PDF Comparison Report</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f5fa;color:#20232b;font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1200px;margin:0 auto;padding:32px 20px}header,.page{background:#fff;border:1px solid #e1e4eb;border-radius:14px;padding:22px;margin-bottom:18px}
h1{font-size:25px;margin:0 0 8px}header p{margin:4px 0;color:#555}h2{font-size:17px;margin:0 0 14px}.changed h2{color:#a62320}
.columns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}article{min-width:0;border:1px solid #e1e4eb;border-radius:10px;overflow:hidden}
h3{font-size:13px;margin:0;padding:10px 12px;background:#f8f9fb;border-bottom:1px solid #e1e4eb;overflow-wrap:anywhere}
pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:14px;font:14px/1.7 ui-monospace,SFMono-Regular,Consolas,monospace;min-height:70px}
del{background:#fee2e2;color:#991b1b;text-decoration:line-through}ins{background:#dcfce7;color:#166534;text-decoration:none}.empty{color:#78808d;font-style:italic}
@media(max-width:720px){.columns{grid-template-columns:1fr}main{padding:16px 10px}}
</style></head><body><main>
<header><h1>PDF Comparison Report</h1>
<p><strong>Original:</strong> ${escapeHtml(files[0].name || 'Original PDF')}</p>
<p><strong>Revised:</strong> ${escapeHtml(files[1].name || 'Revised PDF')}</p>
<p><strong>Pages with text changes:</strong> ${changedPages} of ${pageCount}; <strong>additions:</strong> ${addedWords}; <strong>removals:</strong> ${removedWords}</p>
<p>Green highlights are additions; red strike-throughs are removals. This report compares extracted text, not visual or image-only changes.</p></header>
${pages.join('')}
</main></body></html>`;

    return { bytes: new TextEncoder().encode(report), name: 'PDF_Comparison_Report.html' };
  }
};
