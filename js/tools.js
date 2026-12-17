// Import semua alat dari folder tools/ (edit-pdf DIHAPUS)
import merge from './tools/merge.js';
import split from './tools/split.js';
import compress from './tools/compress.js';
import remove from './tools/remove.js';
import extract from './tools/extract.js';
import organizePages from './tools/organize-pages.js';
import repair from './tools/repair.js';
import ocr from './tools/ocr.js';
import img2pdf from './tools/img2pdf.js';
import word2pdf from './tools/word2pdf.js';
import txt2pdf from './tools/txt2pdf.js';
import html2pdf from './tools/html2pdf.js';
import pdf2img from './tools/pdf2img.js';
import pdf2word from './tools/pdf2word.js';
import pdf2excel from './tools/pdf2excel.js';
import pdf2txt from './tools/pdf2txt.js';
import pdf2markdown from './tools/pdf2markdown.js';
import pdf2pptx from './tools/pdf2pptx.js';
import rotate from './tools/rotate.js';
import watermark from './tools/watermark.js';
import pagenumbers from './tools/pagenumbers.js';
import crop from './tools/crop.js';
import metadata from './tools/metadata.js';
import protect from './tools/protect.js';
import unlock from './tools/unlock.js';
import esign from './tools/esign.js';
import compare from './tools/compare.js';
import aiSummary from './tools/ai-summary.js';
import translatePdf from './tools/translate-pdf.js';

// Kumpulkan menjadi satu array
export const TOOLS = [
  merge, 
  split, 
  compress, 
  remove, 
  extract, 
  organizePages, 
  repair, 
  ocr,
  img2pdf, 
  word2pdf, 
  txt2pdf, 
  html2pdf, 
  pdf2img, 
  pdf2word, 
  pdf2excel, 
  pdf2txt, 
  pdf2markdown,
  pdf2pptx,
  rotate, 
  watermark, 
  pagenumbers, 
  crop, 
  metadata, 
  protect,
  unlock, 
  esign, 
  compare,
  aiSummary,
  translatePdf
];

export const getTool = (id) => TOOLS.find(t => t.id === id);

export const CATEGORIES = [
  { id: 'all', label: 'All Tools' },
  { id: 'organize', label: 'Organize PDF' },
  { id: 'optimize', label: 'Optimize & Repair' },
  { id: 'convert-to', label: 'Convert to PDF' },
  { id: 'convert-from', label: 'Convert from PDF' },
  { id: 'edit', label: 'Edit & Security' },
  { id: 'security', label: 'Advanced Security' }
];
