const stopWords = new Set((
  'a an and are as at be been but by for from had has have he her hers him his i in is it its me my of on or our she that the their them they this to was we were will with you your ' +
  'ada adalah akan atau bagi bahwa dan dari dengan dia ini itu juga karena ke kepada kita lebih oleh pada para saat saya sebagai secara serta tidak untuk yang ' +
  'about after all also am any because before between both can could did do does during each few further how if into most other should some such than then there these through under until very what when where which while who why'
).split(/\s+/));

export async function extractPdfPages(file, { ocrLang = 'eng', onProgress = () => {} } = {}) {
  const task = pdfjsLib.getDocument({ data: file.buffer.slice(0) });
  let document;
  try {
    document = await task.promise;
    const pages = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      let text = content.items
        .map(item => `${item.str || ''}${item.hasEOL ? '\n' : ''}`)
        .join('')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!text) {
        if (!globalThis.Tesseract) {
          throw new Error(`Page ${pageNumber} appears to be scanned, but the local OCR engine is unavailable.`);
        }
        const viewport = page.getViewport({ scale: 2 });
        const canvas = globalThis.document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error(`Could not prepare page ${pageNumber} for OCR.`);
        await page.render({ canvasContext: context, viewport }).promise;
        const result = await Tesseract.recognize(canvas, ocrLang, {
          logger: message => {
            if (message.status === 'recognizing text') {
              const progress = ((pageNumber - 1 + message.progress) / document.numPages) * 100;
              onProgress(progress);
            }
          }
        });
        text = (result.data.text || '').trim();
      }

      pages.push(text);
      onProgress((pageNumber / document.numPages) * 100);
    }
    return pages;
  } finally {
    if (document) await document.destroy();
    else await task.destroy();
  }
}

export function extractiveSummary(pages, length = 'medium') {
  const sentences = pages
    .join('\n')
    .replace(/\s+/g, ' ')
    .match(/[^.!?]+[.!?]?/g)
    ?.map(sentence => sentence.trim())
    .filter(sentence => sentence.length > 0) || [];
  if (!sentences.length) throw new Error('No readable text was found in the PDF.');

  const wordsBySentence = sentences.map(sentence =>
    sentence.toLocaleLowerCase().match(/[\p{L}\p{N}]{2,}/gu)?.filter(word => !stopWords.has(word)) || []
  );
  const frequencies = new Map();
  wordsBySentence.flat().forEach(word => frequencies.set(word, (frequencies.get(word) || 0) + 1));

  const ranked = sentences.map((sentence, index) => {
    const words = wordsBySentence[index];
    const score = words.reduce((total, word) => total + (frequencies.get(word) || 0), 0) / Math.sqrt(Math.max(1, words.length));
    return { sentence, index, score };
  });
  const sentenceLimit = { short: 4, medium: 8, detailed: 14 }[length] || 8;
  const selected = ranked
    .sort((left, right) => right.score - left.score)
    .slice(0, Math.min(sentenceLimit, sentences.length))
    .sort((left, right) => left.index - right.index)
    .map(item => item.sentence);

  return selected.join(' ');
}

export async function requestAiText(provider, apiKey, prompt) {
  if (!apiKey?.trim()) throw new Error('Enter an API key for the selected AI provider.');

  let url;
  let body;
  const headers = { 'Content-Type': 'application/json' };
  if (provider === 'gemini') {
    url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
    headers['x-goog-api-key'] = apiKey.trim();
    body = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2 }
    };
  } else if (provider === 'openai') {
    url = 'https://api.openai.com/v1/chat/completions';
    headers.Authorization = `Bearer ${apiKey.trim()}`;
    body = {
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2
    };
  } else {
    throw new Error('Choose a supported AI provider.');
  }

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
  } catch (error) {
    throw new Error(`Could not connect to ${provider === 'gemini' ? 'Google Gemini' : 'OpenAI'}: ${error.message}`);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`The AI provider returned an unreadable response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const detail = payload?.error?.message || `HTTP ${response.status}`;
    throw new Error(`AI request failed: ${detail}`);
  }

  const text = provider === 'gemini'
    ? payload?.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('').trim()
    : payload?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('The AI provider returned an empty response.');
  return text;
}

export function splitTextIntoChunks(text, maxLength = 10000) {
  const paragraphs = text.split(/\n{2,}/);
  const chunks = [];
  let current = '';
  for (const paragraph of paragraphs) {
    if (paragraph.length > maxLength) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let offset = 0; offset < paragraph.length; offset += maxLength) {
        chunks.push(paragraph.slice(offset, offset + maxLength));
      }
      continue;
    }
    if (current && current.length + paragraph.length + 2 > maxLength) {
      chunks.push(current);
      current = '';
    }
    current = current ? `${current}\n\n${paragraph}` : paragraph;
  }
  if (current) chunks.push(current);
  return chunks;
}
