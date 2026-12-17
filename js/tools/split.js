import { parsePageRanges } from '../page-ranges.js';

class SplitPDFVisualizer {
  constructor(pdfBuffer) {
    this.pdfBuffer = pdfBuffer;
    this.pdfDoc = null;
    this.totalPages = 0;
    this.mode = 'range';          // 'range' | 'pages' | 'size'
    this.rangeMode = 'custom';    // 'custom' | 'fixed'
    this.fixedValue = 1;
    this.customInput = '1-3; 4-6; 7';
    this.extractMode = 'all';     // 'all' | 'select'
    this.selectedPages = new Set();
    this.groups = [];
    this.customDebounce = null;
    this.savePromise = new Promise((resolve) => { this.resolveSave = resolve; });
  }

  async initialize() {
    this.createUI();
    const loadingTask = window.pdfjsLib.getDocument({ data: new Uint8Array(this.pdfBuffer.slice(0)) });
    this.pdfDoc = await loadingTask.promise;
    this.totalPages = this.pdfDoc.numPages;
    this.selectedPages = new Set(Array.from({ length: this.totalPages }, (_, i) => i));
    this.updateGroupsFromState();
    this.renderThumbnails();
    this.setupEventListeners();
  }

  waitForSave() { return this.savePromise; }

  createUI() {
    const container = document.getElementById('ws-options');
    container.innerHTML = `
      <div class="split-ui flex flex-col lg:flex-row gap-6 bg-[#f3f4f6] dark:bg-slate-900 p-4 sm:p-6 rounded-xl border border-gray-300 dark:border-slate-700">
        <!-- LEFT: Preview halaman -->
        <div class="flex-1 min-w-0 bg-white dark:bg-slate-950 rounded-xl border border-gray-200 dark:border-slate-800 p-4 overflow-auto max-h-[640px]">
          <div id="split-preview-grid" class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-5">
            <div class="col-span-full flex flex-col items-center justify-center py-10">
              <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-red mb-3"></div>
              <p class="text-gray-500 text-sm font-semibold">Menyiapkan halaman...</p>
            </div>
          </div>
        </div>

        <!-- RIGHT: Panel kontrol -->
        <aside class="w-full lg:w-[340px] shrink-0 bg-white dark:bg-slate-950 rounded-xl border border-gray-200 dark:border-slate-800 p-5 space-y-5">
          <div>
            <h3 class="text-lg font-extrabold text-gray-900 dark:text-white">Split</h3>
            <p class="text-xs text-gray-500 dark:text-slate-400 mt-1">Pilih metode pemotongan</p>
          </div>

          <!-- Tab: Range / Pages / Size -->
          <div class="grid grid-cols-3 gap-2 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl">
            <button data-split-tab="range" class="split-tab px-2 py-2 rounded-lg text-xs font-bold bg-white dark:bg-slate-700 text-brand-red shadow-sm">Range</button>
            <button data-split-tab="pages" class="split-tab px-2 py-2 rounded-lg text-xs font-bold text-gray-600 dark:text-slate-300">Pages</button>
            <button data-split-tab="size"  class="split-tab px-2 py-2 rounded-lg text-xs font-bold text-gray-600 dark:text-slate-300">Size</button>
          </div>

          <!-- Range mode -->
          <div id="split-range-panel" class="space-y-4">
            <div>
              <p class="text-xs font-bold text-gray-700 dark:text-slate-200 mb-2">Range mode:</p>
              <div class="grid grid-cols-2 gap-2">
                <button data-range-mode="custom" class="range-mode-btn px-2 py-2 rounded-lg text-xs font-bold border border-brand-red text-brand-red bg-red-50 dark:bg-red-950/40">Custom</button>
                <button data-range-mode="fixed"  class="range-mode-btn px-2 py-2 rounded-lg text-xs font-bold border border-gray-200 dark:border-slate-700">Fixed</button>
              </div>
            </div>

            <!-- Fixed input -->
            <div id="split-fixed-wrap" class="hidden">
              <label class="text-xs font-bold text-gray-700 dark:text-slate-200 block mb-1">Split into page ranges of:</label>
              <input id="split-fixed-input" type="number" min="1" max="5000" value="1"
                class="w-full p-2.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-white text-sm" />
            </div>

            <!-- Custom input -->
            <div id="split-custom-wrap">
              <label class="text-xs font-bold text-gray-700 dark:text-slate-200 block mb-1">Page ranges (pisahkan dengan ; )</label>
              <input id="split-custom-input" type="text" value="1-3; 4-6; 7"
                class="w-full p-2.5 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-gray-900 dark:text-white text-sm"
                placeholder="e.g. 1-3; 4-6; 7" />
              <p class="text-[11px] text-gray-500 dark:text-slate-400 mt-1">Tiap range jadi satu PDF terpisah.</p>
            </div>
          </div>

          <!-- Pages mode -->
          <div id="split-pages-panel" class="hidden space-y-3">
            <label class="flex items-start gap-2 text-xs font-semibold text-gray-700 dark:text-slate-200">
              <input type="radio" name="split-pages-mode" value="all" checked class="mt-0.5" />
              <span>Extract all pages <span class="text-gray-400">(setiap halaman jadi PDF sendiri)</span></span>
            </label>
            <label class="flex items-start gap-2 text-xs font-semibold text-gray-700 dark:text-slate-200">
              <input type="radio" name="split-pages-mode" value="select" class="mt-0.5" />
              <span>Select pages <span class="text-gray-400">(klik thumbnail untuk pilih)</span></span>
            </label>
            <p class="text-[11px] text-gray-500 dark:text-slate-400">Halaman terpilih akan diekstrak menjadi satu PDF.</p>
          </div>

          <!-- Size mode (placeholder sederhana) -->
          <div id="split-size-panel" class="hidden space-y-2">
            <p class="text-xs text-gray-500 dark:text-slate-400">Mode Size belum diaktifkan di versi lokal. Gunakan Fixed range.</p>
          </div>

          <!-- Info box -->
          <div id="split-info-box" class="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200 font-semibold">
            This PDF will be split into custom ranges. 0 PDFs will be created.
          </div>

          <button id="split-save-btn" class="w-full px-6 py-3.5 bg-brand-red text-white font-bold rounded-xl shadow-md hover:bg-red-700 transition flex items-center justify-center gap-2">
            <span>Split PDF</span>
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" /></svg>
          </button>
        </aside>
      </div>

      <style>
        .split-thumb { aspect-ratio: 1 / 1.414; background: #e5e7eb; border-radius: 4px; overflow: hidden; display: flex; align-items: center; justify-content: center; }
        .dark .split-thumb { background: #1e293b; }
        .split-thumb canvas { width: 100%; height: 100%; object-fit: contain; }
        .split-group { border: 2px dashed #d1d5db; border-radius: 10px; padding: 8px; }
        .dark .split-group { border-color: #334155; }
        .split-group-label { text-align: center; font-size: 12px; font-weight: 700; color: #6b7280; margin-bottom: 6px; }
        .split-selected { outline: 3px solid #E5322D; outline-offset: 2px; }
      </style>
    `;
  }

  updateGroupsFromState() {
    if (this.mode === 'pages') {
      if (this.extractMode === 'all') {
        this.groups = Array.from({ length: this.totalPages }, (_, i) => [i]);
      } else {
        this.groups = [Array.from(this.selectedPages).sort((a, b) => a - b)];
      }
      return;
    }

    if (this.mode === 'range') {
      if (this.rangeMode === 'fixed') {
        const per = Math.max(1, parseInt(this.fixedValue, 10) || 1);
        const groups = [];
        for (let i = 0; i < this.totalPages; i += per) {
          groups.push(Array.from({ length: Math.min(per, this.totalPages - i) }, (_, k) => i + k));
        }
        this.groups = groups;
      } else {
        const parts = String(this.customInput || '').split(';').map(s => s.trim()).filter(Boolean);
        this.groups = parts.map(part => {
          try { return parsePageRanges(part, this.totalPages); }
          catch { return []; }
        }).filter(g => g.length);
      }
      return;
    }

    this.groups = Array.from({ length: this.totalPages }, (_, i) => [i]);
  }

  updateInfo() {
    const box = document.getElementById('split-info-box');
    if (!box) return;
    const count = this.groups.length;
    let perText = '';
    if (this.mode === 'range' && this.rangeMode === 'fixed') {
      perText = `files of ${this.fixedValue} pages`;
    } else if (this.mode === 'pages' && this.extractMode === 'all') {
      perText = '1 page each';
    } else {
      perText = 'custom ranges';
    }
    box.textContent = `This PDF will be split into ${perText}. ${count} PDFs will be created.`;
  }

  renderThumbnails() {
    const grid = document.getElementById('split-preview-grid');
    grid.innerHTML = '';

    if (!this.groups.length) {
      grid.innerHTML = `<div class="col-span-full text-center text-xs text-gray-500 py-10">Range tidak valid atau kosong. Periksa kembali input range.</div>`;
      this.updateInfo();
      return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;
          const pageIndex = parseInt(el.dataset.pageIndex, 10);
          this.renderThumbnail(pageIndex, el);
          obs.unobserve(el);
        }
      });
    }, { rootMargin: '200px' });

    this.groups.forEach((group, groupIndex) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'split-group col-span-full grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4';
      wrapper.dataset.groupIndex = groupIndex;

      const label = document.createElement('div');
      label.className = 'split-group-label col-span-full';
      label.textContent = `Range ${groupIndex + 1}`;
      wrapper.appendChild(label);

      group.forEach(pageIndex => {
        const card = document.createElement('div');
        card.className = 'split-page-card bg-white dark:bg-slate-900 p-2 rounded-lg border border-gray-200 dark:border-slate-700 cursor-pointer';
        card.dataset.pageIndex = pageIndex;

        card.innerHTML = `
          <div class="split-thumb" id="split-thumb-${pageIndex}">
            <span class="text-gray-400 text-[10px]">Memuat...</span>
          </div>
          <div class="text-center text-[11px] font-bold text-gray-500 dark:text-slate-400 mt-1">${pageIndex + 1}</div>
        `;

        if (this.mode === 'pages' && this.extractMode === 'select' && this.selectedPages.has(pageIndex)) {
          card.classList.add('split-selected');
        }

        wrapper.appendChild(card);
        observer.observe(card);
      });

      grid.appendChild(wrapper);
    });

    this.updateInfo();
  }

  async renderThumbnail(pageIndex, cardElement) {
    const container = cardElement.querySelector('.split-thumb');
    try {
      const page = await this.pdfDoc.getPage(pageIndex + 1);
      const viewport = page.getViewport({ scale: 0.45 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      container.innerHTML = '';
      container.appendChild(canvas);
    } catch {
      container.innerHTML = '<span class="text-red-500 text-[10px]">Gagal</span>';
    }
  }

  setupEventListeners() {
    const self = this;

    document.querySelectorAll('.split-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.split-tab').forEach(b => {
          b.classList.remove('bg-white','dark:bg-slate-700','text-brand-red','shadow-sm');
          b.classList.add('text-gray-600','dark:text-slate-300');
        });
        btn.classList.add('bg-white','dark:bg-slate-700','text-brand-red','shadow-sm');
        btn.classList.remove('text-gray-600','dark:text-slate-300');

        self.mode = btn.dataset.splitTab;
        self.updateVisibilityPanels();
        self.updateGroupsFromState();
        self.renderThumbnails();
      });
    });

    document.querySelectorAll('.range-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.range-mode-btn').forEach(b => {
          b.classList.remove('border-brand-red','text-brand-red','bg-red-50','dark:bg-red-950/40');
          b.classList.add('border-gray-200','dark:border-slate-700');
        });
        btn.classList.add('border-brand-red','text-brand-red','bg-red-50','dark:bg-red-950/40');
        btn.classList.remove('border-gray-200','dark:border-slate-700');

        self.rangeMode = btn.dataset.rangeMode;
        document.getElementById('split-fixed-wrap').classList.toggle('hidden', self.rangeMode !== 'fixed');
        document.getElementById('split-custom-wrap').classList.toggle('hidden', self.rangeMode !== 'custom');
        self.updateGroupsFromState();
        self.renderThumbnails();
      });
    });

    document.getElementById('split-fixed-input')?.addEventListener('input', (e) => {
      self.fixedValue = Math.max(1, parseInt(e.target.value, 10) || 1);
      self.updateGroupsFromState();
      self.renderThumbnails();
    });

    document.getElementById('split-custom-input')?.addEventListener('input', (e) => {
      self.customInput = e.target.value;
      clearTimeout(self.customDebounce);
      self.customDebounce = setTimeout(() => {
        self.updateGroupsFromState();
        self.renderThumbnails();
      }, 250);
    });

    document.querySelectorAll('input[name="split-pages-mode"]').forEach(r => {
      r.addEventListener('change', (e) => {
        self.extractMode = e.target.value;
        self.updateGroupsFromState();
        self.renderThumbnails();
      });
    });

    document.getElementById('split-preview-grid')?.addEventListener('click', (e) => {
      if (self.mode !== 'pages' || self.extractMode !== 'select') return;
      const card = e.target.closest('.split-page-card');
      if (!card) return;
      const idx = parseInt(card.dataset.pageIndex, 10);
      if (self.selectedPages.has(idx)) {
        self.selectedPages.delete(idx);
        card.classList.remove('split-selected');
      } else {
        self.selectedPages.add(idx);
        card.classList.add('split-selected');
      }
      self.updateGroupsFromState();
      self.updateInfo();
    });

    document.getElementById('split-save-btn').addEventListener('click', () => {
      self.updateGroupsFromState();
      if (!self.groups.length || self.groups.some(g => !g.length)) {
        alert('Range tidak valid. Pastikan semua halaman dalam batas PDF.');
        return;
      }
      self.resolveSave(self.groups);
    });
  }

  updateVisibilityPanels() {
    document.getElementById('split-range-panel').classList.toggle('hidden', this.mode !== 'range');
    document.getElementById('split-pages-panel').classList.toggle('hidden', this.mode !== 'pages');
    document.getElementById('split-size-panel').classList.toggle('hidden', this.mode !== 'size');
  }
}

export default {
  id: 'split',
  title: 'Split PDF',
  desc: 'Split the whole PDF, extract a range, or create multiple page-range PDFs in a ZIP.',
  category: 'organize',
  multiple: false,
  accept: 'application/pdf',
  icon: '✂️',
  async run({ files, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to split.');
    onProgress(10);

    const visualizer = new SplitPDFVisualizer(files[0].buffer);
    await visualizer.initialize();
    onProgress(40);

    const groups = await visualizer.waitForSave();
    onProgress(60);

    const { PDFDocument } = window.PDFLib;
    const src = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });

    if (groups.length === 1) {
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, groups[0]);
      pages.forEach(p => out.addPage(p));
      const bytes = await out.save({ useObjectStreams: true });
      onProgress(100);
      document.getElementById('ws-options').innerHTML = '';
      return { bytes, name: 'Split_Document.pdf' };
    }

    if (!globalThis.JSZip) throw new Error('The ZIP export engine is unavailable. Restart the app and try again.');
    const zip = new JSZip();

    for (let i = 0; i < groups.length; i++) {
      const pagePdf = await PDFDocument.create();
      const pages = await pagePdf.copyPages(src, groups[i]);
      pages.forEach(p => pagePdf.addPage(p));
      const bytes = await pagePdf.save({ useObjectStreams: true });
      const name = `part-${i + 1}-pages-${groups[i].map(idx => idx + 1).join('_')}.pdf`;
      zip.file(name, bytes);
      onProgress(60 + ((i + 1) / groups.length) * 35);
    }

    const bytes = await zip.generateAsync({ type: 'uint8array' });
    onProgress(100);
    document.getElementById('ws-options').innerHTML = '';

    return { bytes, name: 'Split_Document.zip' };
  }
};
