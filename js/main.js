import { TOOLS, getTool, CATEGORIES } from './tools.js';
import { syncRemoteSponsor, applySponsors } from './sponsor.js';
import { commerce } from './commerce.js';
import {
  getAnalyticsConsent,
  isAnalyticsConfigured,
  setAnalyticsConsent,
  trackEvent
} from './tracker.js';

let activeTool = null;
let uploadedFiles = [];
let latestResult = null;
let currentCategory = 'all';
const esignPreview = { /* ... biarin aja sama ... */ };
const cropPreview = { /* ... biarin aja sama ... */ };

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const colors = { error: 'bg-red-600 text-white', success: 'bg-emerald-600 text-white', info: 'bg-gray-900 dark:bg-slate-800 text-white border border-gray-700' };
  const el = document.createElement('div');
  el.className = `px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-semibold transition-opacity duration-300 ${colors[type] || colors.info}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 3500);
}

function initTheme() {
  const saved = localStorage.getItem('kitapdf_theme');
  if (saved === 'dark') document.documentElement.classList.add('dark');
  const btn = document.getElementById('dark-mode-btn');
  if (btn) btn.textContent = document.documentElement.classList.contains('dark') ? '☀️' : '🌙';
}

function initApp() {
  initTheme();
  initAnalyticsConsent();
  ['total-tools-nav', 'total-tools-hero', 'total-tools-about'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = TOOLS.length;
  });

  renderCategories();
  renderTools();
  document.getElementById('search-input')?.addEventListener('input', renderTools);
  setupDropzone();
  setupCommerceTestUi();

  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  syncRemoteSponsor().then(() => applySponsors());
  trackEvent('app_launched');
}

function setupCommerceTestUi() {
  if (!commerce.isTestMode()) return;
  const openButton = document.getElementById('commerce-open');
  const modal = document.getElementById('commerce-modal');
  const region = document.getElementById('commerce-region');
  const status = document.getElementById('commerce-test-status');
  const providerLabel = document.getElementById('commerce-provider-label');
  if (!openButton || !modal || !region || !status || !providerLabel) return;

  openButton.classList.remove('hidden');
  const updateStatus = () => { status.textContent = commerce.isNoAdsActive() ? 'TEST: No Ads aktif. Tidak ada pembayaran sungguhan.' : 'TEST: No Ads belum aktif.'; };
  const updateProvider = () => { providerLabel.textContent = region.value === 'ID' ? 'Indonesia · Midtrans Sandbox' : 'International · Lemon Squeezy'; };
  const closeModal = () => modal.classList.add('hidden');

  openButton.addEventListener('click', () => { updateStatus(); updateProvider(); modal.classList.remove('hidden'); });
  document.getElementById('commerce-close')?.addEventListener('click', closeModal);
  modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
  region.addEventListener('change', updateProvider);
  document.getElementById('commerce-test-purchase')?.addEventListener('click', () => {
    const provider = region.value === 'ID' ? 'midtrans' : 'lemon-squeezy';
    commerce.activateTestPurchase(provider); applySponsors(); updateStatus();
    showToast(`Simulasi ${providerLabel.textContent}: No Ads aktif untuk tes lokal.`, 'success');
  });
  document.getElementById('commerce-test-donation')?.addEventListener('click', () => showToast('Simulasi donasi saja—tidak ada pembayaran yang diproses.', 'info'));
  document.getElementById('commerce-test-reset')?.addEventListener('click', () => { commerce.clearTestPurchase(); applySponsors(); updateStatus(); showToast('Status No Ads simulasi sudah direset.', 'info'); });
}

function initAnalyticsConsent() {
  localStorage.removeItem('kitapdf_uid');
  const banner = document.getElementById('analytics-consent');
  const settings = document.getElementById('analytics-settings');
  const separator = document.getElementById('analytics-settings-separator');
  const accept = document.getElementById('analytics-accept');
  const decline = document.getElementById('analytics-decline');

  if (!isAnalyticsConfigured()) { settings?.classList.add('hidden'); separator?.classList.add('hidden'); banner?.classList.add('hidden'); return; }
  settings?.classList.remove('hidden'); separator?.classList.remove('hidden');
  if (getAnalyticsConsent() === 'granted' || getAnalyticsConsent() === 'denied') { banner?.classList.add('hidden'); } else { banner?.classList.remove('hidden'); }

  settings?.addEventListener('click', () => banner?.classList.remove('hidden'));
  accept?.addEventListener('click', () => { setAnalyticsConsent('granted'); banner?.classList.add('hidden'); });
  decline?.addEventListener('click', () => { setAnalyticsConsent('denied'); banner?.classList.add('hidden'); });
}

function renderCategories() {
  const bar = document.getElementById('category-bar');
  if (!bar) return;
  bar.innerHTML = CATEGORIES.map(c => `
    <button onclick="filterCategory('${c.id}')" class="px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors ${currentCategory === c.id ? 'bg-gray-900 text-white dark:bg-brand-red' : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-200 hover:border-gray-300'}">
      ${c.label} ${c.id === 'all' ? `(${TOOLS.length})` : ''}
    </button>
  `).join('');
}

function filterCategory(cat) { currentCategory = cat; renderCategories(); renderTools(); }

function renderTools() {
  const grid = document.getElementById('tools-grid');
  if (!grid) return;
  const searchInput = document.getElementById('search-input');
  const query = searchInput ? searchInput.value.trim().toLowerCase() : '';

  const filtered = TOOLS.filter(t => (currentCategory === 'all' || t.category === currentCategory) && (t.title.toLowerCase().includes(query) || t.desc.toLowerCase().includes(query)));

  if (filtered.length === 0) { grid.innerHTML = `<p class="col-span-full text-center text-gray-500 py-10">No tools found.</p>`; return; }

  const cards = filtered.map(t => `
    <button onclick="openTool('${t.id}')" class="tool-card relative bg-white dark:bg-slate-900 p-6 rounded-2xl border border-gray-200/80 dark:border-slate-800 text-left focus:outline-none">
      ${t.badge ? `<span class="absolute top-4 right-4 text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-red-50 dark:bg-red-950 text-brand-red border border-red-100 dark:border-red-900">${t.badge}</span>` : ''}
      <div class="w-12 h-12 rounded-xl bg-gray-50 dark:bg-slate-800 flex items-center justify-center text-3xl mb-4">${t.icon}</div>
      <h3 class="text-lg font-bold text-gray-900 dark:text-white mb-1">${t.title}</h3>
      <p class="text-sm text-gray-500 dark:text-slate-400 leading-relaxed line-clamp-2">${t.desc}</p>
    </button>
  `);

  if (cards.length > 8 && currentCategory === 'all' && !query) cards.splice(8, 0, `<div id="sponsor-wrapper-infeed" class="hidden col-span-full my-2 w-full flex justify-center"></div>`);

  grid.innerHTML = cards.join('');
  applySponsors();
}

function openTool(id) {
  activeTool = getTool(id);
  if (!activeTool) return;

  if (activeTool.id !== 'esign') clearEsignDocumentPreview().catch(error => showToast(`Unable to close the E-Sign preview: ${error.message}`, 'error'));
  if (activeTool.id !== 'crop') clearCropDocumentPreview().catch(error => showToast(`Unable to close the Crop PDF preview: ${error.message}`, 'error'));
  
  uploadedFiles = []; latestResult = null;

  document.getElementById('home-view').classList.add('hidden');
  document.getElementById('workspace-view').classList.remove('hidden');
  document.getElementById('ws-title').textContent = activeTool.title;
  document.getElementById('ws-desc').textContent = activeTool.desc;
  document.getElementById('ws-icon').textContent = activeTool.icon;
  
  // --- REVISI TEKS TOMBOL MERAH ---
  document.getElementById('btn-label').textContent = (activeTool.id === 'organize-pages') ? 'Process PDF' : activeTool.title;
  
  const processingLabel = document.getElementById('ws-processing-label');
  if (processingLabel) {
    processingLabel.textContent = ['ai-summary', 'translate-pdf'].includes(activeTool.id) ? 'Local extraction; BYOK sends text to your selected AI provider' : '100% Processed Locally on Your Device';
  }

  const fi = document.getElementById('file-input');
  fi.accept = activeTool.accept; fi.multiple = !!activeTool.multiple; fi.value = '';

  document.getElementById('ws-file-section').classList.add('hidden');
  document.getElementById('result-section').classList.add('hidden');
  document.getElementById('progress-wrapper').classList.add('hidden');
  document.getElementById('ws-options').classList.add('hidden');

  if (activeTool.directEditor && activeTool.id !== 'edit-pdf') {
    document.getElementById('dropzone').classList.add('hidden');
    document.getElementById('direct-editor').classList.remove('hidden');
    document.getElementById('direct-textarea').value = '';
  } else {
    document.getElementById('dropzone').classList.remove('hidden');
    document.getElementById('direct-editor').classList.add('hidden');
  }

  renderOptions(activeTool.id);
  window.scrollTo(0, 0);
}

function renderOptions(toolId) {
  const box = document.getElementById('ws-options');
  box.innerHTML = '';
  const inputCls = 'w-full p-2.5 rounded-lg border border-gray-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-gray-900 dark:text-white text-sm';

  if (toolId === 'pdf2txt') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Pages to Extract</label>
      <input type="text" id="opt-pages" class="${inputCls}" value="all" placeholder="e.g., 1-3, 5 or all" />
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Keeps line breaks where possible. Scanned pages need OCR first.</p>`;
  } else if (toolId === 'txt2pdf') {
    box.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-sm font-bold mb-2">Page Size</label>
          <select id="opt-txt-page-size" class="${inputCls}"><option value="a4" selected>A4</option><option value="letter">US Letter</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Orientation</label>
          <select id="opt-txt-orientation" class="${inputCls}"><option value="portrait" selected>Portrait</option><option value="landscape">Landscape</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Font Size</label>
          <select id="opt-txt-font-size" class="${inputCls}"><option value="10">Small · 10 pt</option><option value="12" selected>Medium · 12 pt</option><option value="14">Large · 14 pt</option><option value="16">Extra large · 16 pt</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Margin</label>
          <select id="opt-txt-margin" class="${inputCls}"><option value="10">10 mm</option><option value="15" selected>15 mm</option><option value="20">20 mm</option></select>
        </div>
      </div>
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Long text automatically wraps and continues onto new pages.</p>`;
  } else if (toolId === 'html2pdf') {
    box.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-sm font-bold mb-2">Page Size</label>
          <select id="opt-html-page-size" class="${inputCls}"><option value="a4" selected>A4</option><option value="letter">US Letter</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Orientation</label>
          <select id="opt-html-orientation" class="${inputCls}"><option value="portrait" selected>Portrait</option><option value="landscape">Landscape</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Margin</label>
          <select id="opt-html-margin" class="${inputCls}"><option value="5">5 mm</option><option value="10" selected>10 mm</option><option value="15">15 mm</option></select>
        </div>
      </div>
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Scripts, embedded frames, and external images are removed for safe offline rendering.</p>`;
  } else if (toolId === 'pdf2img') {
    box.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-sm font-bold mb-2">Image Resolution</label>
          <select id="opt-image-resolution" class="${inputCls}"><option value="100">100 DPI</option><option value="150" selected>150 DPI</option><option value="200">200 DPI</option><option value="300">300 DPI</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">JPG Quality</label>
          <select id="opt-image-quality" class="${inputCls}"><option value="0.75">75%</option><option value="0.85">85%</option><option value="0.9" selected>90%</option><option value="0.95">95%</option></select>
        </div>
      </div>
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Each PDF page becomes one JPG in a ZIP.</p>`;
  } else if (toolId === 'img2pdf') {
    box.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-sm font-bold mb-2">PDF Page Size</label>
          <select id="opt-image-page-size" class="${inputCls}"><option value="a4" selected>A4</option><option value="letter">US Letter</option><option value="image">Fit page to image</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Orientation</label>
          <select id="opt-image-orientation" class="${inputCls}"><option value="auto" selected>Auto</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Page Margin</label>
          <select id="opt-image-margin" class="${inputCls}"><option value="0" selected>None</option><option value="10">10 mm</option><option value="20">20 mm</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Image Placement</label>
          <select id="opt-image-fit" class="${inputCls}"><option value="contain" selected>Fit whole image</option><option value="cover">Fill page</option></select>
        </div>
      </div>`;
  } else if (toolId === 'compare') {
    box.innerHTML = `<p class="text-xs text-gray-500 dark:text-slate-400">Upload the original PDF first and the revised PDF second. The report highlights added and removed text page by page.</p>`;
  } else if (toolId === 'merge') {
    box.innerHTML = `<p class="text-xs text-gray-500 dark:text-slate-400">Use the up/down arrows to arrange the merging order of PDF files.</p>`;
  } else if (toolId === 'split') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Split Mode</label>
      <select id="opt-split-mode" class="${inputCls} mb-3" onchange="document.getElementById('split-range-wrap').classList.toggle('hidden', this.value !== 'range'); document.getElementById('split-groups-wrap').classList.toggle('hidden', this.value !== 'groups');">
        <option value="range">Extract a range into one PDF</option>
        <option value="all">Split every page into separate PDFs (ZIP)</option>
        <option value="groups">Split into multiple page ranges (ZIP)</option>
      </select>
      <div id="split-range-wrap">
        <label class="block text-sm font-bold mb-2">Pages to Keep</label>
        <input type="text" id="opt-pages" class="${inputCls}" value="1" />
      </div>
      <div id="split-groups-wrap" class="hidden">
        <label class="block text-sm font-bold mb-2">Page Ranges (separate with ;)</label>
        <input type="text" id="opt-groups" class="${inputCls}" placeholder="e.g., 1-3; 4-6; 7" />
        <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Each range becomes a separate PDF in the ZIP archive.</p>
      </div>`;
  } else if (toolId === 'extract') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Pages to Extract</label>
      <input type="text" id="opt-pages" class="${inputCls} mb-3" value="all" placeholder="e.g., 1-3, 5 or all" />
      <label class="block text-sm font-bold mb-2">Output</label>
      <select id="opt-extract-mode" class="${inputCls}">
        <option value="single" selected>Selected pages in one PDF</option>
        <option value="separate">One PDF per page (ZIP)</option>
      </select>`;
  } else if (toolId === 'remove') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Pages to Remove</label>
      <input type="text" id="opt-pages" class="${inputCls}" placeholder="Enter page numbers or ranges" />
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">The remaining pages keep their original order.</p>`;
  } else if (toolId === 'organize-pages') {
    box.innerHTML = `<p class="text-xs text-gray-500 dark:text-slate-400">Loading visual editor... Silakan klik tombol <b>Process PDF</b> di bawah untuk mulai mengatur halaman.</p>`;
  } else if (toolId === 'compress') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Compression Level</label>
      <select id="opt-level" class="${inputCls}">
        <option value="low">Lossless (preserve all page content)</option>
        <option value="medium" selected>Balanced (compress scanned pages)</option>
        <option value="high">Smaller scans (stronger compression)</option>
      </select>
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Text-based pages remain selectable. Only pages without extractable text are raster-compressed.</p>`;
  } else if (toolId === 'rotate') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Pages to Rotate</label>
      <select id="opt-rotate-mode" class="${inputCls} mb-3" onchange="document.getElementById('rotate-range-wrap').classList.toggle('hidden', this.value === 'all')">
        <option value="all" selected>All pages</option>
        <option value="range">Selected pages</option>
      </select>
      <div id="rotate-range-wrap" class="hidden mb-3">
        <label class="block text-sm font-bold mb-2">Pages (e.g., 1-3, 5)</label>
        <input type="text" id="opt-rotate-pages" class="${inputCls}" value="1" />
      </div>
      <label class="block text-sm font-bold mb-2">Rotation Angle</label>
      <select id="opt-angle" class="${inputCls}">
        <option value="90">90° clockwise</option>
        <option value="180">180°</option>
        <option value="270">90° counterclockwise</option>
      </select>`;
  } else if (toolId === 'watermark') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Watermark Text</label>
      <input type="text" id="opt-text" class="${inputCls} mb-3" value="CONFIDENTIAL" />
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-sm font-bold mb-2">Position</label>
          <select id="opt-watermark-position" class="${inputCls}"><option value="diagonal" selected>Diagonal center</option><option value="center">Center</option><option value="top">Top center</option><option value="bottom">Bottom center</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Size</label>
          <select id="opt-watermark-size" class="${inputCls}"><option value="30">Small</option><option value="50" selected>Medium</option><option value="72">Large</option><option value="100">Extra large</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Rotation</label>
          <select id="opt-watermark-angle" class="${inputCls}"><option value="0">0°</option><option value="45" selected>45°</option><option value="90">90°</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Color</label>
          <select id="opt-watermark-color" class="${inputCls}"><option value="gray" selected>Gray</option><option value="black">Black</option><option value="red">Red</option><option value="blue">Blue</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Opacity</label>
          <select id="opt-opacity" class="${inputCls}"><option value="0.15">Light (15%)</option><option value="0.25" selected>Medium (25%)</option><option value="0.45">Strong (45%)</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Pages</label>
          <input type="text" id="opt-watermark-pages" class="${inputCls}" placeholder="All pages or e.g. 1-3, 5" />
        </div>
      </div>`;
  } else if (toolId === 'pagenumbers') {
    box.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label class="block text-sm font-bold mb-2">Format</label>
          <select id="opt-num-format" class="${inputCls}"><option value="number">1, 2, 3</option><option value="slash">1 / N</option><option value="of">Page 1 of N</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Position</label>
          <select id="opt-num-pos" class="${inputCls}"><option value="bottom-center">Bottom Center</option><option value="bottom-right">Bottom Right</option><option value="bottom-left">Bottom Left</option><option value="top-left">Top Left</option><option value="top-center">Top Center</option><option value="top-right">Top Right</option></select>
        </div>
        <div><label class="block text-sm font-bold mb-2">Start Number</label>
          <input type="number" min="1" max="999999" id="opt-num-start" class="${inputCls}" value="1" />
        </div>
        <div><label class="block text-sm font-bold mb-2">Margin from Edge (mm)</label>
          <input type="number" min="0" max="100" step="1" id="opt-num-margin" class="${inputCls}" value="7" />
        </div>
        <div class="sm:col-span-2"><label class="block text-sm font-bold mb-2">Pages to Number</label>
          <input type="text" id="opt-num-pages" class="${inputCls}" placeholder="All pages or e.g. 1-3, 5" />
        </div>
      </div>`;
  } else if (toolId === 'crop') {
    box.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <p class="text-sm font-bold">Select the area to keep</p>
            <p class="text-[11px] text-gray-500 dark:text-slate-400">Drag the frame to move it; drag its handles to resize. The same crop edges are used on selected pages.</p>
          </div>
          <div class="flex items-center justify-between sm:justify-end gap-2">
            <button type="button" id="crop-preview-prev" aria-label="Previous preview page" class="px-2.5 py-1 rounded border border-gray-200 dark:border-slate-600 text-sm disabled:opacity-40">‹</button>
            <span id="crop-preview-page-label" class="text-xs text-gray-600 dark:text-slate-300 whitespace-nowrap">No PDF loaded</span>
            <button type="button" id="crop-preview-next" aria-label="Next preview page" class="px-2.5 py-1 rounded border border-gray-200 dark:border-slate-600 text-sm disabled:opacity-40">›</button>
          </div>
        </div>
        <p id="crop-preview-status" role="status" class="py-8 text-center text-xs text-gray-500 dark:text-slate-400">Upload a PDF to preview and crop it.</p>
        <p id="crop-preview-warning" role="status" class="hidden text-xs text-amber-700 dark:text-amber-300"></p>
        <div id="crop-preview-stage" class="hidden relative mx-auto w-fit max-w-full overflow-hidden rounded-lg border border-gray-300 dark:border-slate-600 bg-white shadow-sm">
          <canvas id="crop-preview-canvas" class="block h-auto max-w-full"></canvas>
          <div id="crop-selection" tabindex="0" role="group" aria-label="Crop selection. Drag to move, or use the handles to resize." class="absolute z-10 border-2 border-dashed border-brand-red bg-white/10 cursor-move select-none" style="touch-action:none;box-shadow:0 0 0 9999px rgba(15,23,42,.38)">
            <span data-crop-handle="n" aria-hidden="true" class="absolute left-1/2 -translate-x-1/2 -top-1.5 w-3 h-3 rounded-full border-2 border-brand-red bg-white cursor-ns-resize"></span>
            <span data-crop-handle="ne" aria-hidden="true" class="absolute -right-1.5 -top-1.5 w-3 h-3 rounded-full border-2 border-brand-red bg-white cursor-nesw-resize"></span>
            <span data-crop-handle="e" aria-hidden="true" class="absolute top-1/2 -translate-y-1/2 -right-1.5 w-3 h-3 rounded-full border-2 border-brand-red bg-white cursor-ew-resize"></span>
            <span data-crop-handle="se" aria-hidden="true" class="absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-full border-2 border-brand-red bg-white cursor-nwse-resize"></span>
            <span data-crop-handle="s" aria-hidden="true" class="absolute left-1/2 -translate-x-1/2 -bottom-1.5 w-3 h-3 rounded-full border-2 border-brand-red bg-white cursor-ns-resize"></span>
            <span data-crop-handle="sw" aria-hidden="true" class="absolute -left-1.5 -bottom-1.5 w-3 h-3 rounded-full border-2 border-brand-red bg-white cursor-nesw-resize"></span>
            <span data-crop-handle="w" aria-hidden="true" class="absolute top-1/2 -translate-y-1/2 -left-1.5 w-3 h-3 rounded-full border-2 border-brand-red bg-white cursor-ew-resize"></span>
            <span data-crop-handle="nw" aria-hidden="true" class="absolute -left-1.5 -top-1.5 w-3 h-3 rounded-full border-2 border-brand-red bg-white cursor-nwse-resize"></span>
          </div>
        </div>
        <div>
          <label class="block text-sm font-bold mb-2">Crop Margins (mm)</label>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div><label class="block text-xs font-semibold mb-1" for="opt-crop-top">Top</label><input type="number" min="0" max="500" step="0.1" id="opt-crop-top" class="${inputCls}" value="10" /></div>
            <div><label class="block text-xs font-semibold mb-1" for="opt-crop-right">Right</label><input type="number" min="0" max="500" step="0.1" id="opt-crop-right" class="${inputCls}" value="10" /></div>
            <div><label class="block text-xs font-semibold mb-1" for="opt-crop-bottom">Bottom</label><input type="number" min="0" max="500" step="0.1" id="opt-crop-bottom" class="${inputCls}" value="10" /></div>
            <div><label class="block text-xs font-semibold mb-1" for="opt-crop-left">Left</label><input type="number" min="0" max="500" step="0.1" id="opt-crop-left" class="${inputCls}" value="10" /></div>
          </div>
        </div>
        <div>
          <label class="block text-sm font-bold mb-2" for="opt-crop-pages">Pages to Crop</label>
          <input type="text" id="opt-crop-pages" class="${inputCls}" placeholder="All pages or e.g. 1-3, 5" />
          <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Leave blank to crop every page. Preview any page to check how the crop fits before applying.</p>
        </div>
      </div>`;
  } else if (toolId === 'metadata') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Action</label>
      <select id="opt-meta-mode" class="${inputCls} mb-3" onchange="document.getElementById('meta-fields').classList.toggle('hidden', this.value === 'sanitize')">
        <option value="edit">Edit Metadata</option>
        <option value="sanitize">Sanitize (remove document metadata)</option>
      </select>
      <div id="meta-fields">
        <label class="block text-sm font-bold mb-1">PDF Title</label>
        <input type="text" id="opt-title" class="${inputCls} mb-2" value="My Document" />
        <label class="block text-sm font-bold mb-1">Author</label>
        <input type="text" id="opt-author" class="${inputCls} mb-2" value="Anonymous" />
        <label class="block text-sm font-bold mb-1">Subject</label>
        <input type="text" id="opt-subject" class="${inputCls} mb-2" />
        <label class="block text-sm font-bold mb-1">Keywords (comma-separated)</label>
        <input type="text" id="opt-keywords" class="${inputCls} mb-2" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label class="block text-sm font-bold mb-1">Creator</label><input type="text" id="opt-creator" class="${inputCls}" value="KitaPDF Desktop" /></div>
          <div><label class="block text-sm font-bold mb-1">Producer</label><input type="text" id="opt-producer" class="${inputCls}" value="KitaPDF Desktop" /></div>
        </div>
        <label class="block text-sm font-bold mt-2 mb-1">Creation Date</label>
        <input type="date" id="opt-creation-date" class="${inputCls}" />
        <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Sanitize removes the PDF Info dictionary and catalog XMP metadata only.</p>
      </div>`;
  } else if (toolId === 'pdf2markdown') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Pages to Convert</label>
      <input type="text" id="opt-pages" class="${inputCls}" value="all" placeholder="e.g., 1-3, 5 or all" />
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Headings are inferred from text size; visual layout and complex tables may not convert exactly.</p>`;
  } else if (toolId === 'pdf2pptx') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Pages to Convert</label>
      <input type="text" id="opt-pages" class="${inputCls} mb-3" value="all" placeholder="e.g., 1-3, 5 or all" />
      <label class="block text-sm font-bold mb-2">Slide Image Resolution</label>
      <select id="opt-pptx-resolution" class="${inputCls}">
        <option value="100">100 DPI · smaller file</option>
        <option value="150" selected>150 DPI · balanced</option>
        <option value="200">200 DPI · sharper text</option>
      </select>
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Each selected PDF page becomes one full-slide image.</p>`;
  } else if (toolId === 'unlock') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">PDF Password (if required)</label>
      <input type="password" id="opt-unlock-password" class="${inputCls}" autocomplete="current-password" />
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">This tool only removes encryption from files you are authorized to unlock.</p>`;
  } else if (toolId === 'protect') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Password</label>
      <input type="password" id="opt-protect-password" class="${inputCls} mb-3" autocomplete="new-password" />
      <label class="block text-sm font-bold mb-2">Confirm Password</label>
      <input type="password" id="opt-protect-confirm" class="${inputCls}" autocomplete="new-password" />
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">AES-256 encryption is applied locally. Keep this password safe; it cannot be recovered.</p>`;
  } else if (toolId === 'esign') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Signature Method</label>
      <select id="opt-sign-mode" class="${inputCls} mb-3" onchange="
        document.getElementById('opt-sign-text-wrap').classList.toggle('hidden', this.value !== 'text');
        document.getElementById('opt-sign-draw-wrap').classList.toggle('hidden', this.value !== 'draw');
        document.getElementById('opt-sign-image-wrap').classList.toggle('hidden', this.value !== 'image');
        document.getElementById('opt-sign-text-size-wrap').classList.toggle('hidden', this.value !== 'text');
        document.getElementById('opt-sign-image-size-wrap').classList.toggle('hidden', this.value === 'text');
      ">
        <option value="text">Type signature</option>
        <option value="draw">Draw signature</option>
        <option value="image">Upload signature image</option>
      </select>
      <div id="opt-sign-text-wrap" class="mb-3"><label class="block text-sm font-bold mb-2">Signature Text</label><input type="text" id="opt-signature" class="${inputCls}" value="Your Signature" /></div>
      <div id="opt-sign-draw-wrap" class="hidden mb-3">
        <label class="block text-sm font-bold mb-2">Draw Your Signature</label>
        <canvas id="signature-pad" width="600" height="180" aria-label="Draw signature here" style="touch-action:none" class="w-full h-auto rounded-lg border border-gray-300 bg-white"></canvas>
        <button type="button" id="clear-signature-pad" class="mt-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-slate-700 text-xs font-semibold">Clear drawing</button>
      </div>
      <div id="opt-sign-image-wrap" class="hidden mb-3">
        <label class="block text-sm font-bold mb-2">Upload Signature Image (PNG/JPEG)</label>
        <input type="file" id="opt-sign-image" accept="image/png,image/jpeg" class="${inputCls}" />
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        <div><label class="block text-sm font-bold mb-2">Position</label>
          <select id="opt-sign-position" class="${inputCls}">
            <option value="bottom-right">Bottom Right</option><option value="bottom-left">Bottom Left</option><option value="bottom-center">Bottom Center</option>
            <option value="top-right">Top Right</option><option value="top-left">Top Left</option><option value="top-center">Top Center</option>
            <option value="center">Center</option><option value="custom">Custom (drag on preview)</option>
          </select>
        </div>
        <div id="opt-sign-text-size-wrap"><label class="block text-sm font-bold mb-2">Text Size (pt)</label><input type="number" id="opt-sign-text-size" min="8" max="200" value="24" class="${inputCls}" /></div>
        <div id="opt-sign-image-size-wrap" class="hidden"><label class="block text-sm font-bold mb-2">Image Width (pt)</label><input type="number" id="opt-sign-image-width" min="24" max="500" value="160" class="${inputCls}" /></div>
      </div>
      <label class="block text-sm font-bold mb-2">Apply to Pages</label>
      <select id="opt-sign-target" class="${inputCls}" onchange="document.getElementById('opt-sign-pages-wrap').classList.toggle('hidden', this.value !== 'specific')">
        <option value="last">Last Page</option><option value="first">First Page</option><option value="all">All Pages</option><option value="specific">Specific Pages</option>
      </select>`;
    box.insertAdjacentHTML('beforeend', `
      <div id="opt-sign-pages-wrap" class="hidden mt-3"><label class="block text-sm font-bold mb-2">Pages (e.g., 1-3, 5)</label><input type="text" id="opt-sign-pages" class="${inputCls}" value="1" /></div>
      <div class="mt-5">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div><p class="text-sm font-bold">Position on PDF</p><p class="text-[11px] text-gray-500 dark:text-slate-400">Drag the signature to place it.</p></div>
          <div class="flex items-center gap-2">
            <button type="button" id="esign-preview-prev" aria-label="Previous preview page" class="px-2.5 py-1 rounded border border-gray-200 dark:border-slate-600 text-sm disabled:opacity-40">‹</button>
            <span id="esign-preview-page-label" class="text-xs text-gray-600 dark:text-slate-300">No PDF loaded</span>
            <button type="button" id="esign-preview-next" aria-label="Next preview page" class="px-2.5 py-1 rounded border border-gray-200 dark:border-slate-600 text-sm disabled:opacity-40">›</button>
          </div>
        </div>
        <p id="esign-preview-status" role="status" class="py-8 text-center text-xs text-gray-500 dark:text-slate-400">Upload a PDF to preview and place your signature.</p>
        <div id="esign-preview-stage" class="hidden relative mx-auto max-w-full w-fit overflow-hidden rounded-lg border border-gray-300 dark:border-slate-600 bg-white shadow-sm">
          <canvas id="esign-preview-canvas" class="block h-auto max-w-full"></canvas>
          <div id="esign-signature-overlay" role="button" tabindex="0" aria-label="Drag to position the signature" class="absolute z-10 flex items-center justify-center overflow-hidden rounded border-2 border-dashed border-brand-red bg-red-50/20 text-center text-blue-900 cursor-move select-none" style="touch-action:none"></div>
        </div>
        <input type="hidden" id="opt-sign-x-ratio" /><input type="hidden" id="opt-sign-y-ratio" />
      </div>`);
  } else if (toolId === 'ocr') {
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">OCR Language</label>
      <select id="opt-ocr-lang" class="${inputCls}">
        <option value="eng">English (eng)</option>
        <option value="ind">Indonesian (ind)</option>
        <option value="eng+ind">English + Indonesian (eng+ind)</option>
      </select>
      <p class="text-[11px] text-gray-500 dark:text-slate-400 mt-2">Creates a searchable PDF while keeping the scanned page appearance. First use may download OCR language data.</p>`;
  } else if (toolId === 'ai-summary') {
    const savedKey = localStorage.getItem('kitapdf_ai_key') || '';
    box.innerHTML = `
      <label class="block text-sm font-bold mb-2">Summarization Engine</label>
      <select id="opt-ai-provider" class="${inputCls} mb-3" onchange="
        document.getElementById('ai-key-wrap').classList.toggle('hidden', this.value === 'local');
        document.getElementById('summary-length-wrap').classList.toggle('hidden', this.value !== 'local');
        document.getElementById('ai-consent-wrap').classList.toggle('hidden', this.value === 'local');
      ">
        <option value="local">Local Extractive Summary (100% Offline, Free)</option>
        <option value="gemini">Google Gemini API (BYOK)</option>
        <option value="openai">OpenAI API (BYOK)</option>
      </select>
      <div id="ai-key-wrap" class="hidden mb-3"><label class="block text-sm font-bold mb-1">API Key (stored locally)</label><input type="password" id="opt-ai-key" class="${inputCls}" value="${esc(savedKey)}" placeholder="Paste your API key..." autocomplete="off" /></div>
      <div id="summary-length-wrap" class="mb-3">
        <label class="block text-sm font-bold mb-2">Summary Length</label>
        <select id="opt-summary-length" class="${inputCls}"><option value="short">Short</option><option value="medium" selected>Balanced</option><option value="detailed">Detailed</option></select>
      </div>
      <label class="block text-sm font-bold mb-2">OCR Language for Scanned Pages</label>
      <select id="opt-ai-ocr-lang" class="${inputCls} mb-3">
        <option value="eng">English</option><option value="ind">Indonesian</option><option value="eng+ind">English + Indonesian</option>
      </select>
      <div id="ai-consent-wrap" class="hidden p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
        <label class="flex items-start gap-2"><input id="opt-ai-consent" type="checkbox" class="mt-0.5" /><span>Send extracted PDF text to the selected AI provider.</span></label>
      </div>
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Scanned pages use local OCR. Local extractive mode keeps document text on this device.</p>`;
  } else if (toolId === 'translate-pdf') {
    const savedKey = localStorage.getItem('kitapdf_ai_key') || '';
    const languages = ['English', 'Indonesian', 'Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Japanese', 'Chinese (Simplified)'];
    const languageOptions = languages.map(language => `<option value="${esc(language)}">${esc(language)}</option>`).join('');
    box.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        <div><label class="block text-sm font-bold mb-2">Source Language</label><select id="opt-translate-source" class="${inputCls}">${languageOptions}</select></div>
        <div><label class="block text-sm font-bold mb-2">Translate To</label><select id="opt-translate-target" class="${inputCls}">${languages.map(language => `<option value="${esc(language)}" ${language === 'Indonesian' ? 'selected' : ''}>${esc(language)}</option>`).join('')}</select></div>
      </div>
      <label class="block text-sm font-bold mb-2">Translation Provider</label>
      <select id="opt-ai-provider" class="${inputCls} mb-3"><option value="gemini">Google Gemini API (BYOK)</option><option value="openai">OpenAI API (BYOK)</option></select>
      <label class="block text-sm font-bold mb-1">API Key (stored locally)</label>
      <input type="password" id="opt-ai-key" class="${inputCls} mb-3" value="${esc(savedKey)}" placeholder="Paste your API key..." autocomplete="off" />
      <label class="block text-sm font-bold mb-2">OCR Language for Scanned Pages</label>
      <select id="opt-translate-ocr-lang" class="${inputCls} mb-3">
        <option value="eng">English</option><option value="ind">Indonesian</option><option value="spa">Spanish</option><option value="fra">French</option><option value="deu">German</option><option value="por">Portuguese</option><option value="ita">Italian</option><option value="jpn">Japanese</option><option value="chi_sim">Chinese (Simplified)</option>
      </select>
      <div class="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
        <label class="flex items-start gap-2"><input id="opt-ai-consent" type="checkbox" class="mt-0.5" /><span>Send extracted PDF text to the selected AI provider.</span></label>
      </div>
      <p class="mt-2 text-[11px] text-gray-500 dark:text-slate-400">Scanned pages are read with local OCR. The translated PDF keeps source page sizes and page breaks, but its pages are rasterized.</p>`;
  } else {
    box.innerHTML = `<p class="text-xs text-gray-500 dark:text-slate-400">This tool does not require additional settings.</p>`;
  }
  
  if (toolId === 'esign') { setupSignaturePad(); setupEsignPlacement(); }
  if (toolId === 'crop') setupCropPlacement();
}

function setupSignaturePad() {
  const canvas = document.getElementById('signature-pad');
  const context = canvas?.getContext('2d');
  if (!canvas || !context) return;
  context.lineWidth = 3; context.lineCap = 'round'; context.lineJoin = 'round'; context.strokeStyle = '#172033';
  let drawing = false;
  const pointFromEvent = event => {
    const bounds = canvas.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * canvas.width / bounds.width, y: (event.clientY - bounds.top) * canvas.height / bounds.height };
  };
  canvas.addEventListener('pointerdown', event => { event.preventDefault(); drawing = true; canvas.setPointerCapture(event.pointerId); const point = pointFromEvent(event); context.beginPath(); context.moveTo(point.x, point.y); context.lineTo(point.x, point.y); context.stroke(); canvas.dataset.hasSignature = 'true'; });
  canvas.addEventListener('pointermove', event => { if (!drawing) return; const point = pointFromEvent(event); context.lineTo(point.x, point.y); context.stroke(); });
  const stopDrawing = () => { drawing = false; };
  canvas.addEventListener('pointerup', () => { stopDrawing(); refreshEsignSignatureOverlay(); });
  canvas.addEventListener('pointercancel', stopDrawing); canvas.addEventListener('lostpointercapture', stopDrawing);
  document.getElementById('clear-signature-pad')?.addEventListener('click', () => { context.clearRect(0, 0, canvas.width, canvas.height); delete canvas.dataset.hasSignature; refreshEsignSignatureOverlay(); });
}

function setupCropPlacement() {
  const stage = document.getElementById('crop-preview-stage');
  const canvas = document.getElementById('crop-preview-canvas');
  const selection = document.getElementById('crop-selection');
  if (!stage || !canvas || !selection) return;

  cropPreview.resizeObserver?.disconnect();
  cropPreview.canvas = canvas; cropPreview.selection = selection;
  cropPreview.resizeObserver = new ResizeObserver(updateCropSelectionGeometry);
  cropPreview.resizeObserver.observe(stage);

  for (const id of ['opt-crop-top', 'opt-crop-right', 'opt-crop-bottom', 'opt-crop-left']) {
    document.getElementById(id)?.addEventListener('input', () => {
      const inputs = getCropMarginInputs();
      const margins = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, Number(input?.value)]));
      if (Object.values(margins).some(value => !Number.isFinite(value) || value < 0 || value > 500)) return;
      updateCropSelectionGeometry();
    });
  }

  document.getElementById('crop-preview-prev')?.addEventListener('click', () => { if (cropPreview.pageNumber <= 1) return; cropPreview.pageNumber -= 1; renderCropPagePreview().catch(showCropPreviewError); });
  document.getElementById('crop-preview-next')?.addEventListener('click', () => { if (cropPreview.pageNumber >= cropPreview.pageCount) return; cropPreview.pageNumber += 1; renderCropPagePreview().catch(showCropPreviewError); });

  selection.addEventListener('pointerdown', event => {
    if (!cropPreview.baseViewport || !canvas.clientWidth || !canvas.clientHeight) return;
    event.preventDefault();
    const handle = event.target.closest('[data-crop-handle]')?.dataset.cropHandle || '';
    cropPreview.drag = { pointerId: event.pointerId, handle, startX: event.clientX, startY: event.clientY, rect: getCropSelectionRect() };
    selection.setPointerCapture(event.pointerId);
  });
  selection.addEventListener('pointermove', event => { if (cropPreview.drag?.pointerId !== event.pointerId) return; updateCropSelectionFromDrag(event.clientX, event.clientY); });
  const stopCropDrag = event => { if (cropPreview.drag?.pointerId === event.pointerId) cropPreview.drag = null; };
  selection.addEventListener('pointerup', stopCropDrag); selection.addEventListener('pointercancel', stopCropDrag); selection.addEventListener('lostpointercapture', stopCropDrag);

  selection.addEventListener('keydown', event => {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction) return; event.preventDefault();
    const rect = getCropSelectionRect(); const step = event.shiftKey ? 10 : 2;
    const width = canvas.clientWidth; const height = canvas.clientHeight;
    if (event.shiftKey) { rect.width = Math.max(20, Math.min(width - rect.x, rect.width + direction[0] * step)); rect.height = Math.max(20, Math.min(height - rect.y, rect.height + direction[1] * step)); }
    else { rect.x = Math.max(0, Math.min(width - rect.width, rect.x + direction[0] * step)); rect.y = Math.max(0, Math.min(height - rect.height, rect.y + direction[1] * step)); }
    setCropMarginsFromRect(rect);
  });

  updateCropPreviewNavigation();
  refreshCropDocumentPreview().catch(showCropPreviewError);
}

function getCropMarginInputs() {
  return { top: document.getElementById('opt-crop-top'), right: document.getElementById('opt-crop-right'), bottom: document.getElementById('opt-crop-bottom'), left: document.getElementById('opt-crop-left') };
}

function getCropSelectionRect() {
  const selection = cropPreview.selection;
  return { x: Number.parseFloat(selection?.style.left) || 0, y: Number.parseFloat(selection?.style.top) || 0, width: Number.parseFloat(selection?.style.width) || 0, height: Number.parseFloat(selection?.style.height) || 0 };
}

function updateCropSelectionGeometry() {
  const { baseViewport, canvas, selection } = cropPreview;
  const warning = document.getElementById('crop-preview-warning');
  if (!baseViewport || !canvas || !selection || !canvas.clientWidth || !canvas.clientHeight) return;

  const inputs = getCropMarginInputs();
  const margins = Object.fromEntries(Object.entries(inputs).map(([side, input]) => [side, Number(input?.value)]));
  const pointsPerMillimeter = 72 / 25.4;
  const scaleX = canvas.clientWidth / baseViewport.width; const scaleY = canvas.clientHeight / baseViewport.height;
  const left = margins.left * pointsPerMillimeter * scaleX; const right = margins.right * pointsPerMillimeter * scaleX;
  const top = margins.top * pointsPerMillimeter * scaleY; const bottom = margins.bottom * pointsPerMillimeter * scaleY;

  if (Object.values(margins).some(value => !Number.isFinite(value) || value < 0) || left + right >= canvas.clientWidth || top + bottom >= canvas.clientHeight) {
    selection.classList.add('hidden');
    if (warning) { warning.textContent = 'These margins leave no crop area on the previewed page.'; warning.classList.remove('hidden'); }
    return;
  }
  if (warning) warning.classList.add('hidden');
  selection.classList.remove('hidden');
  selection.style.left = `${left}px`; selection.style.top = `${top}px`;
  selection.style.width = `${canvas.clientWidth - left - right}px`; selection.style.height = `${canvas.clientHeight - top - bottom}px`;
}

function setCropMarginsFromRect(rect) {
  const { baseViewport, canvas } = cropPreview;
  if (!baseViewport || !canvas?.clientWidth || !canvas.clientHeight) return;
  const pointsPerMillimeter = 72 / 25.4;
  const widthMm = baseViewport.width / pointsPerMillimeter; const heightMm = baseViewport.height / pointsPerMillimeter;
  const margins = { top: rect.y / canvas.clientHeight * heightMm, right: (canvas.clientWidth - rect.x - rect.width) / canvas.clientWidth * widthMm, bottom: (canvas.clientHeight - rect.y - rect.height) / canvas.clientHeight * heightMm, left: rect.x / canvas.clientWidth * widthMm };
  const roundedMargins = Object.fromEntries(Object.entries(margins).map(([side, value]) => [side, Number(value.toFixed(1))]));
  for (const [side, input] of Object.entries(getCropMarginInputs())) { if (input) input.value = String(roundedMargins[side]); }
  updateCropSelectionGeometry();
}

function updateCropSelectionFromDrag(clientX, clientY) {
  const drag = cropPreview.drag; const { canvas } = cropPreview;
  if (!drag || !canvas) return;
  const width = canvas.clientWidth; const height = canvas.clientHeight;
  const minSize = Math.min(20, width / 4, height / 4);
  const dx = clientX - drag.startX; const dy = clientY - drag.startY;
  const rect = { ...drag.rect }; const handle = drag.handle;
  if (!handle) { rect.x = Math.max(0, Math.min(width - rect.width, drag.rect.x + dx)); rect.y = Math.max(0, Math.min(height - rect.height, drag.rect.y + dy)); }
  else {
    const right = drag.rect.x + drag.rect.width; const bottom = drag.rect.y + drag.rect.height;
    if (handle.includes('w')) { rect.x = Math.max(0, Math.min(right - minSize, drag.rect.x + dx)); rect.width = right - rect.x; }
    if (handle.includes('e')) { rect.width = Math.max(minSize, Math.min(width - drag.rect.x, drag.rect.width + dx)); }
    if (handle.includes('n')) { rect.y = Math.max(0, Math.min(bottom - minSize, drag.rect.y + dy)); rect.height = bottom - rect.y; }
    if (handle.includes('s')) { rect.height = Math.max(minSize, Math.min(height - drag.rect.y, drag.rect.height + dy)); }
  }
  setCropMarginsFromRect(rect);
}

function updateCropPreviewNavigation() {
  const label = document.getElementById('crop-preview-page-label');
  const previous = document.getElementById('crop-preview-prev');
  const next = document.getElementById('crop-preview-next');
  if (label) label.textContent = cropPreview.pageCount ? `Page ${cropPreview.pageNumber} of ${cropPreview.pageCount}` : 'No PDF loaded';
  if (previous) previous.disabled = cropPreview.pageNumber <= 1;
  if (next) next.disabled = cropPreview.pageNumber >= cropPreview.pageCount;
}

function setupEsignPlacement() {
  const stage = document.getElementById('esign-preview-stage');
  const canvas = document.getElementById('esign-preview-canvas');
  const overlay = document.getElementById('esign-signature-overlay');
  if (!stage || !canvas || !overlay) return;

  esignPreview.resizeObserver?.disconnect();
  esignPreview.stage = stage; esignPreview.canvas = canvas; esignPreview.overlay = overlay;
  esignPreview.resizeObserver = new ResizeObserver(updateEsignOverlayGeometry);

  const position = document.getElementById('opt-sign-position');
  position?.addEventListener('change', () => { setEsignPresetPosition(position.value); updateEsignOverlayGeometry(); });
  document.getElementById('opt-sign-mode')?.addEventListener('change', () => { refreshEsignSignatureOverlay(); });
  document.getElementById('opt-signature')?.addEventListener('input', refreshEsignSignatureOverlay);
  document.getElementById('opt-sign-text-size')?.addEventListener('input', updateEsignOverlayGeometry);
  document.getElementById('opt-sign-image-width')?.addEventListener('input', updateEsignOverlayGeometry);
  document.getElementById('opt-sign-image')?.addEventListener('change', refreshEsignSignatureOverlay);
  document.getElementById('esign-preview-prev')?.addEventListener('click', () => { if (esignPreview.pageNumber > 1) { esignPreview.pageNumber -= 1; renderEsignPagePreview().catch(showEsignPreviewError); } });
  document.getElementById('esign-preview-next')?.addEventListener('click', () => { if (esignPreview.pageNumber < esignPreview.pageCount) { esignPreview.pageNumber += 1; renderEsignPagePreview().catch(showEsignPreviewError); } });

  let dragOffsetX = 0; let dragOffsetY = 0;
  overlay.addEventListener('pointerdown', event => { if (overlay.classList.contains('hidden')) return; event.preventDefault(); const bounds = overlay.getBoundingClientRect(); dragOffsetX = event.clientX - bounds.left; dragOffsetY = event.clientY - bounds.top; overlay.setPointerCapture(event.pointerId); });
  overlay.addEventListener('pointermove', event => { if (!overlay.hasPointerCapture(event.pointerId)) return; const bounds = stage.getBoundingClientRect(); placeEsignSignature(event.clientX - bounds.left - dragOffsetX, event.clientY - bounds.top - dragOffsetY); });
  overlay.addEventListener('keydown', event => {
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key]; if (!direction) return; event.preventDefault();
    const step = event.shiftKey ? 10 : 2;
    const maxX = Math.max(0, stage.clientWidth - overlay.offsetWidth); const maxY = Math.max(0, stage.clientHeight - overlay.offsetHeight);
    const xRatio = Number(document.getElementById('opt-sign-x-ratio')?.value || 1); const yRatio = Number(document.getElementById('opt-sign-y-ratio')?.value || 1);
    placeEsignSignature(xRatio * maxX + direction[0] * step, yRatio * maxY + direction[1] * step);
  });

  setEsignPresetPosition(position?.value || 'bottom-right');
  esignPreview.resizeObserver.observe(stage);
  refreshEsignSignatureOverlay();
  refreshEsignDocumentPreview().catch(showEsignPreviewError);
}

function getEsignPresetRatios(position) {
  const ratios = { 'bottom-right': [1, 1], 'bottom-left': [0, 1], 'bottom-center': [0.5, 1], 'top-right': [1, 0], 'top-left': [0, 0], 'top-center': [0.5, 0], center: [0.5, 0.5], custom: [1, 1] };
  return ratios[position] || ratios['bottom-right'];
}

function setEsignPresetPosition(position) {
  const [x, y] = getEsignPresetRatios(position);
  const xInput = document.getElementById('opt-sign-x-ratio'); const yInput = document.getElementById('opt-sign-y-ratio');
  if (xInput) xInput.value = String(x); if (yInput) yInput.value = String(y);
}

function placeEsignSignature(left, top) {
  const { stage, overlay } = esignPreview;
  if (!stage || !overlay) return;
  const maxX = Math.max(0, stage.clientWidth - overlay.offsetWidth); const maxY = Math.max(0, stage.clientHeight - overlay.offsetHeight);
  const x = Math.min(maxX, Math.max(0, left)); const y = Math.min(maxY, Math.max(0, top));
  const xInput = document.getElementById('opt-sign-x-ratio'); const yInput = document.getElementById('opt-sign-y-ratio');
  if (xInput) xInput.value = String(maxX ? x / maxX : 0); if (yInput) yInput.value = String(maxY ? y / maxY : 0);
  const position = document.getElementById('opt-sign-position'); if (position) position.value = 'custom';
  overlay.style.left = `${x}px`; overlay.style.top = `${y}px`;
}

function updateEsignOverlayGeometry() {
  const { stage, canvas, overlay, viewport } = esignPreview;
  if (!stage || !canvas || !overlay || !viewport || overlay.classList.contains('hidden')) return;

  const mode = document.getElementById('opt-sign-mode')?.value || 'text';
  const displayScale = canvas.clientWidth / viewport.width;
  const pixelsPerPoint = viewport.scale * displayScale;
  const textSize = Number(document.getElementById('opt-sign-text-size')?.value) || 24;
  const imageWidth = Number(document.getElementById('opt-sign-image-width')?.value) || 160;
  const widthPoints = mode === 'text' ? Math.max(textSize, (document.getElementById('opt-signature')?.value || 'Your Signature').length * textSize * 0.6) : imageWidth;
  const heightPoints = mode === 'text' ? textSize : imageWidth / esignPreview.signatureAspectRatio;
  const width = Math.min(stage.clientWidth, widthPoints * pixelsPerPoint);
  const height = Math.min(stage.clientHeight, heightPoints * pixelsPerPoint);
  overlay.style.width = `${width}px`; overlay.style.height = `${height}px`;
  const text = overlay.querySelector('span'); if (text) text.style.fontSize = `${textSize * pixelsPerPoint}px`;

  const maxX = Math.max(0, stage.clientWidth - overlay.offsetWidth); const maxY = Math.max(0, stage.clientHeight - overlay.offsetHeight);
  const xRatio = Number(document.getElementById('opt-sign-x-ratio')?.value || 0); const yRatio = Number(document.getElementById('opt-sign-y-ratio')?.value || 0);
  overlay.style.left = `${Math.max(0, Math.min(maxX, xRatio * maxX))}px`; overlay.style.top = `${Math.max(0, Math.min(maxY, yRatio * maxY))}px`;
}

function refreshEsignSignatureOverlay() {
  const overlay = esignPreview.overlay;
  if (!overlay) return;
  overlay.replaceChildren();
  const mode = document.getElementById('opt-sign-mode')?.value || 'text';
  if (mode === 'text') {
    const text = document.createElement('span');
    text.textContent = document.getElementById('opt-signature')?.value || 'Your Signature';
    text.style.cssText = 'font-family:Georgia,serif;font-style:italic;white-space:nowrap;pointer-events:none';
    overlay.appendChild(text); overlay.classList.remove('hidden');
  } else {
    let source = '';
    if (mode === 'draw') { const signatureCanvas = document.getElementById('signature-pad'); if (signatureCanvas?.dataset.hasSignature) source = signatureCanvas.toDataURL('image/png'); }
    else { const file = document.getElementById('opt-sign-image')?.files?.[0]; if (file) { if (esignPreview.signatureFile !== file) { if (esignPreview.signatureUrl) URL.revokeObjectURL(esignPreview.signatureUrl); esignPreview.signatureFile = file; esignPreview.signatureUrl = URL.createObjectURL(file); } source = esignPreview.signatureUrl; } }
    if (!source) { overlay.classList.add('hidden'); return; }
    const image = document.createElement('img'); image.src = source; image.alt = 'Signature'; image.draggable = false;
    image.style.cssText = 'width:100%;height:100%;object-fit:contain;pointer-events:none';
    image.addEventListener('load', () => { if (!image.isConnected) return; if (image.naturalHeight) esignPreview.signatureAspectRatio = image.naturalWidth / image.naturalHeight; updateEsignOverlayGeometry(); });
    image.addEventListener('error', () => showToast('Unable to preview this signature image.', 'error'));
    overlay.appendChild(image); overlay.classList.remove('hidden');
  }
  updateEsignOverlayGeometry();
}

async function releaseEsignPreviewResources() {
  const renderTask = esignPreview.renderTask; esignPreview.renderTask = null;
  if (renderTask) { renderTask.cancel(); try { await renderTask.promise; } catch (error) { if (error?.name !== 'RenderingCancelledException') throw error; } }
  const loadingTask = esignPreview.loadingTask; const pdf = esignPreview.pdf;
  esignPreview.loadingTask = null; esignPreview.pdf = null; esignPreview.viewport = null;
  if (loadingTask) await loadingTask.destroy(); if (pdf) await pdf.destroy();
}

async function clearEsignDocumentPreview() {
  esignPreview.generation += 1; esignPreview.renderGeneration += 1;
  await releaseEsignPreviewResources();
  esignPreview.pageNumber = 1; esignPreview.pageCount = 0;
  esignPreview.resizeObserver?.disconnect(); esignPreview.resizeObserver = null;
  if (esignPreview.signatureUrl) URL.revokeObjectURL(esignPreview.signatureUrl);
  esignPreview.signatureUrl = null; esignPreview.signatureFile = null;
}

async function releaseCropPreviewResources() {
  const renderTask = cropPreview.renderTask; cropPreview.renderTask = null;
  if (renderTask) { renderTask.cancel(); try { await renderTask.promise; } catch (error) { if (error?.name !== 'RenderingCancelledException') throw error; } }
  const loadingTask = cropPreview.loadingTask; const pdf = cropPreview.pdf;
  cropPreview.loadingTask = null; cropPreview.pdf = null; cropPreview.baseViewport = null;
  if (loadingTask) await loadingTask.destroy(); if (pdf) await pdf.destroy();
}

async function clearCropDocumentPreview() {
  cropPreview.generation += 1; cropPreview.renderGeneration += 1;
  await releaseCropPreviewResources();
  cropPreview.pageNumber = 1; cropPreview.pageCount = 0; cropPreview.drag = null;
  cropPreview.resizeObserver?.disconnect(); cropPreview.resizeObserver = null;
}

async function refreshCropDocumentPreview() {
  const generation = ++cropPreview.generation; cropPreview.renderGeneration += 1;
  await releaseCropPreviewResources();
  if (generation !== cropPreview.generation || activeTool?.id !== 'crop') return;
  cropPreview.pageNumber = 1; cropPreview.pageCount = 0;
  updateCropPreviewNavigation();
  const status = document.getElementById('crop-preview-status'); const stage = document.getElementById('crop-preview-stage');
  if (!status || !stage) return;
  const file = uploadedFiles[0];
  if (!file) { stage.classList.add('hidden'); status.classList.remove('hidden'); status.textContent = 'Upload a PDF to preview and crop it.'; updateCropPreviewNavigation(); return; }

  stage.classList.add('hidden'); status.classList.remove('hidden'); status.textContent = 'Loading PDF preview...';
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(file.buffer.slice(0)) });
  cropPreview.loadingTask = loadingTask;
  let pdf;
  try { pdf = await loadingTask.promise; } catch (error) { if (generation !== cropPreview.generation) return; cropPreview.loadingTask = null; throw error; }
  if (generation !== cropPreview.generation) { await pdf.destroy(); return; }
  cropPreview.loadingTask = null; cropPreview.pdf = pdf; cropPreview.pageNumber = 1; cropPreview.pageCount = pdf.numPages;
  updateCropPreviewNavigation(); await renderCropPagePreview(generation);
}

async function renderCropPagePreview(documentGeneration = cropPreview.generation) {
  const { pdf, canvas } = cropPreview;
  const status = document.getElementById('crop-preview-status'); const stage = document.getElementById('crop-preview-stage');
  if (!pdf || !canvas || !stage) return;
  const renderGeneration = ++cropPreview.renderGeneration;
  if (cropPreview.renderTask) { const previousTask = cropPreview.renderTask; cropPreview.renderTask = null; previousTask.cancel(); try { await previousTask.promise; } catch (error) { if (error?.name !== 'RenderingCancelledException') throw error; } }
  if (documentGeneration !== cropPreview.generation || renderGeneration !== cropPreview.renderGeneration) return;
  const page = await pdf.getPage(cropPreview.pageNumber);
  if (documentGeneration !== cropPreview.generation || renderGeneration !== cropPreview.renderGeneration) return;
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.min(1.5, 620 / baseViewport.width, 780 / baseViewport.height);
  const viewport = page.getViewport({ scale });
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext('2d'); if (!context) throw new Error('PDF preview canvas is unavailable.');
  const renderTask = page.render({ canvasContext: context, viewport }); cropPreview.renderTask = renderTask;
  try { await renderTask.promise; } catch (error) { if (error?.name === 'RenderingCancelledException') return; throw error; } finally { if (cropPreview.renderTask === renderTask) cropPreview.renderTask = null; }
  if (documentGeneration !== cropPreview.generation || renderGeneration !== cropPreview.renderGeneration) return;
  cropPreview.baseViewport = baseViewport; stage.classList.remove('hidden'); status?.classList.add('hidden');
  cropPreview.resizeObserver?.observe(stage); updateCropSelectionGeometry(); updateCropPreviewNavigation();
}

function showCropPreviewError(error) {
  showToast(`Unable to preview the PDF: ${error.message}`, 'error');
  const status = document.getElementById('crop-preview-status');
  if (status) { status.textContent = 'Could not load this PDF preview. You can still enter crop margins manually.'; status.classList.remove('hidden'); }
}

async function refreshEsignDocumentPreview() {
  const generation = ++esignPreview.generation; esignPreview.renderGeneration += 1;
  await releaseEsignPreviewResources();
  if (generation !== esignPreview.generation || activeTool?.id !== 'esign') return;
  esignPreview.pageNumber = 1; esignPreview.pageCount = 0;
  updateEsignPreviewNavigation();
  const status = document.getElementById('esign-preview-status'); const stage = document.getElementById('esign-preview-stage');
  if (!status || !stage) return;
  const file = uploadedFiles[0];
  if (!file) { stage.classList.add('hidden'); status.classList.remove('hidden'); status.textContent = 'Upload a PDF to preview and place your signature.'; updateEsignPreviewNavigation(); return; }

  stage.classList.add('hidden'); status.classList.remove('hidden'); status.textContent = 'Loading PDF preview...';
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(file.buffer.slice(0)) });
  esignPreview.loadingTask = loadingTask;
  let pdf;
  try { pdf = await loadingTask.promise; } catch (error) { if (generation !== esignPreview.generation) return; esignPreview.loadingTask = null; throw error; }
  if (generation !== esignPreview.generation) { await pdf.destroy(); return; }
  esignPreview.loadingTask = null; esignPreview.pdf = pdf; esignPreview.pageNumber = 1; esignPreview.pageCount = pdf.numPages;
  updateEsignPreviewNavigation(); await renderEsignPagePreview(generation);
}

async function renderEsignPagePreview(documentGeneration = esignPreview.generation) {
  const { pdf, canvas } = esignPreview;
  const status = document.getElementById('esign-preview-status'); const stage = document.getElementById('esign-preview-stage');
  if (!pdf || !canvas || !stage) return;
  const renderGeneration = ++esignPreview.renderGeneration;
  if (esignPreview.renderTask) { const previousTask = esignPreview.renderTask; esignPreview.renderTask = null; previousTask.cancel(); try { await previousTask.promise; } catch (error) { if (error?.name !== 'RenderingCancelledException') throw error; } }
  if (documentGeneration !== esignPreview.generation || renderGeneration !== esignPreview.renderGeneration) return;
  const page = await pdf.getPage(esignPreview.pageNumber);
  if (documentGeneration !== esignPreview.generation || renderGeneration !== esignPreview.renderGeneration) return;
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = Math.min(1.5, 620 / baseViewport.width);
  const viewport = page.getViewport({ scale });
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext('2d'); if (!context) throw new Error('PDF preview canvas is unavailable.');
  const renderTask = page.render({ canvasContext: context, viewport }); esignPreview.renderTask = renderTask;
  try { await renderTask.promise; } catch (error) { if (error?.name === 'RenderingCancelledException') return; throw error; } finally { if (esignPreview.renderTask === renderTask) esignPreview.renderTask = null; }
  if (documentGeneration !== esignPreview.generation || renderGeneration !== esignPreview.renderGeneration) return;
  esignPreview.viewport = viewport; stage.classList.remove('hidden'); status?.classList.add('hidden');
  esignPreview.resizeObserver?.observe(stage); refreshEsignSignatureOverlay(); updateEsignPreviewNavigation();
}

function updateEsignPreviewNavigation() {
  const label = document.getElementById('esign-preview-page-label');
  const previous = document.getElementById('esign-preview-prev');
  const next = document.getElementById('esign-preview-next');
  if (label) label.textContent = esignPreview.pageCount ? `Page ${esignPreview.pageNumber} of ${esignPreview.pageCount}` : 'No PDF loaded';
  if (previous) previous.disabled = esignPreview.pageNumber <= 1;
  if (next) next.disabled = esignPreview.pageNumber >= esignPreview.pageCount;
}

function showEsignPreviewError(error) {
  showToast(`Unable to preview the PDF: ${error.message}`, 'error');
  const status = document.getElementById('esign-preview-status');
  if (status) { status.textContent = 'Could not load this PDF preview. You can still use the preset positions.'; status.classList.remove('hidden'); }
}

function goHome(cat) {
  if (activeTool?.id === 'esign') clearEsignDocumentPreview().catch(error => showToast(`Unable to close the E-Sign preview: ${error.message}`, 'error'));
  if (activeTool?.id === 'crop') clearCropDocumentPreview().catch(error => showToast(`Unable to close the Crop PDF preview: ${error.message}`, 'error'));
  document.getElementById('workspace-view').classList.add('hidden');
  document.getElementById('home-view').classList.remove('hidden');
  if (cat === 'all') { currentCategory = 'all'; const si = document.getElementById('search-input'); if (si) si.value = ''; renderCategories(); renderTools(); }
}

function setupDropzone() {
  const dz = document.getElementById('dropzone'); const fi = document.getElementById('file-input');
  dz.addEventListener('click', () => fi.click());
  fi.addEventListener('change', (e) => { handleFiles(e.target.files); fi.value = ''; });
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dropzone-active'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dropzone-active'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('dropzone-active'); handleFiles(e.dataTransfer.files); });
}

function isFileAccepted(file, accept) {
  if (!accept || accept === '*/*') return true;
  const rules = accept.split(',').map(s => s.trim().toLowerCase());
  const name = file.name.toLowerCase(); const type = (file.type || '').toLowerCase();
  return rules.some(r => {
    if (r.startsWith('.')) return name.endsWith(r);
    if (r.endsWith('/*')) return type.startsWith(r.slice(0, -1));
    return type === r || (r === 'application/pdf' && name.endsWith('.pdf'));
  });
}

async function handleFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length || !activeTool) return;

  if (activeTool.directEditor) {
    const f = files[0]; const text = await f.text();
    document.getElementById('direct-textarea').value = text;
    showToast(`Loaded "${f.name}" into editor.`, 'success');
    return;
  }

  const valid = files.filter(f => isFileAccepted(f, activeTool.accept));
  if (valid.length < files.length) showToast(`Skipped unsupported file(s). Expected: ${activeTool.accept}`, 'error');
  if (!valid.length) return;

  const toProcess = activeTool.multiple ? valid : [valid[0]];
  if (!activeTool.multiple) uploadedFiles = [];

  for (const f of toProcess) {
    const buffer = await f.arrayBuffer();
    let pageCount = null;
    if (f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf') {
      try { const doc = await PDFLib.PDFDocument.load(buffer, { ignoreEncryption: true }); pageCount = doc.getPageCount(); } catch { /* ignore */ }
    }
    uploadedFiles.push({ name: f.name, type: f.type, buffer, size: f.size, pageCount });
  }

  document.getElementById('ws-file-section').classList.remove('hidden');
  document.getElementById('ws-options').classList.remove('hidden');
  document.getElementById('result-section').classList.add('hidden');
  renderFileList();
  if (activeTool.id === 'esign') refreshEsignDocumentPreview().catch(showEsignPreviewError);
  if (activeTool.id === 'crop') refreshCropDocumentPreview().catch(showCropPreviewError);
}

function renderFileList() {
  document.getElementById('file-count').textContent = uploadedFiles.length;
  document.getElementById('file-list').innerHTML = uploadedFiles.map((f, i) => `
    <li class="flex justify-between items-center p-3 bg-white dark:bg-slate-800 rounded-lg border border-gray-200 dark:border-slate-700">
      <div class="flex items-center gap-3 truncate">
        ${activeTool.multiple ? `<div class="flex flex-col gap-0.5"><button onclick="moveFile(${i}, -1)" class="text-gray-400 hover:text-brand-red text-xs">▲</button><button onclick="moveFile(${i}, 1)" class="text-gray-400 hover:text-brand-red text-xs">▼</button></div>` : ''}
        <span class="text-sm font-semibold truncate max-w-[200px] sm:max-w-xs">${esc(f.name)}</span>
        <span class="text-xs text-gray-400">${f.pageCount ? `${f.pageCount} pages &bull; ` : ''}${(f.size / 1024).toFixed(1)} KB</span>
      </div>
      <button onclick="removeFile(${i})" class="text-red-500 hover:text-red-700 text-xs font-bold bg-red-50 dark:bg-red-950/50 px-2 py-1 rounded">Remove</button>
    </li>
  `).join('');
}

function moveFile(index, dir) {
  if (index + dir < 0 || index + dir >= uploadedFiles.length) return;
  [uploadedFiles[index], uploadedFiles[index + dir]] = [uploadedFiles[index + dir], uploadedFiles[index]];
  renderFileList();
}

function removeFile(index) {
  uploadedFiles.splice(index, 1);
  if (activeTool?.id === 'esign') refreshEsignDocumentPreview().catch(showEsignPreviewError);
  if (activeTool?.id === 'crop') refreshCropDocumentPreview().catch(showCropPreviewError);
  if (uploadedFiles.length === 0) { document.getElementById('ws-file-section').classList.add('hidden'); document.getElementById('ws-options').classList.add('hidden'); }
  else { renderFileList(); }
}

function clearWorkspaceFiles() {
  uploadedFiles = [];
  if (activeTool?.id === 'esign') refreshEsignDocumentPreview().catch(showEsignPreviewError);
  if (activeTool?.id === 'crop') refreshCropDocumentPreview().catch(showCropPreviewError);
  document.getElementById('ws-file-section').classList.add('hidden');
  document.getElementById('ws-options').classList.add('hidden');
  document.getElementById('result-section').classList.add('hidden');
  document.getElementById('file-list').innerHTML = '';
}

async function runTool() {
  if (!activeTool) return;
  if (!activeTool.directEditor && uploadedFiles.length === 0) {
    showToast('Please select a file first.', 'error');
    return;
  }

  const options = {};
  const val = (id) => document.getElementById(id)?.value;
  
  if (val('opt-pages') !== undefined) options.pages = val('opt-pages');
  if (val('opt-split-mode') !== undefined) options.splitMode = val('opt-split-mode');
  if (val('opt-groups') !== undefined) options.groups = val('opt-groups');
  if (val('opt-extract-mode') !== undefined) options.extractionMode = val('opt-extract-mode');
  if (val('opt-order') !== undefined) options.order = val('opt-order');
  if (val('opt-rotate-mode') !== undefined) options.rotateMode = val('opt-rotate-mode');
  if (options.rotateMode === 'range') options.rotatePages = val('opt-rotate-pages');
  if (val('opt-angle') !== undefined) options.angle = val('opt-angle');
  if (val('opt-text') !== undefined) options.text = val('opt-text');
  if (val('opt-opacity') !== undefined) options.opacity = val('opt-opacity');
  if (val('opt-watermark-position') !== undefined) options.position = val('opt-watermark-position');
  if (val('opt-watermark-size') !== undefined) options.size = val('opt-watermark-size');
  if (val('opt-watermark-angle') !== undefined) options.angle = val('opt-watermark-angle');
  if (val('opt-watermark-color') !== undefined) options.color = val('opt-watermark-color');
  if (val('opt-watermark-pages') !== undefined) options.watermarkPages = val('opt-watermark-pages');
  if (val('opt-num-format') !== undefined) options.numFormat = val('opt-num-format');
  if (val('opt-num-pos') !== undefined) options.numPos = val('opt-num-pos');
  if (val('opt-num-start') !== undefined) options.startNumber = val('opt-num-start');
  if (val('opt-num-margin') !== undefined) options.numMargin = val('opt-num-margin');
  if (val('opt-num-pages') !== undefined) options.numPages = val('opt-num-pages');
  if (val('opt-margin') !== undefined) options.margin = val('opt-margin');
  if (val('opt-image-resolution') !== undefined) options.resolution = val('opt-image-resolution');
  if (val('opt-image-quality') !== undefined) options.quality = val('opt-image-quality');
  if (val('opt-image-page-size') !== undefined) options.pageSize = val('opt-image-page-size');
  if (val('opt-image-orientation') !== undefined) options.orientation = val('opt-image-orientation');
  if (val('opt-image-margin') !== undefined) options.margin = val('opt-image-margin');
  if (val('opt-image-fit') !== undefined) options.fit = val('opt-image-fit');
  if (val('opt-pptx-resolution') !== undefined) options.presentationResolution = val('opt-pptx-resolution');
  if (val('opt-txt-page-size') !== undefined) options.txtPageSize = val('opt-txt-page-size');
  if (val('opt-txt-orientation') !== undefined) options.txtOrientation = val('opt-txt-orientation');
  if (val('opt-txt-font-size') !== undefined) options.txtFontSize = val('opt-txt-font-size');
  if (val('opt-txt-margin') !== undefined) options.txtMargin = val('opt-txt-margin');
  if (val('opt-html-page-size') !== undefined) options.htmlPageSize = val('opt-html-page-size');
  if (val('opt-html-orientation') !== undefined) options.htmlOrientation = val('opt-html-orientation');
  if (val('opt-html-margin') !== undefined) options.htmlMargin = val('opt-html-margin');
  if (val('opt-crop-pages') !== undefined) options.cropPages = val('opt-crop-pages');
  if (val('opt-crop-top') !== undefined) options.topMarginMm = val('opt-crop-top');
  if (val('opt-crop-right') !== undefined) options.rightMarginMm = val('opt-crop-right');
  if (val('opt-crop-bottom') !== undefined) options.bottomMarginMm = val('opt-crop-bottom');
  if (val('opt-crop-left') !== undefined) options.leftMarginMm = val('opt-crop-left');
  if (val('opt-meta-mode') !== undefined) options.metaMode = val('opt-meta-mode');
  if (val('opt-title') !== undefined) options.title = val('opt-title');
  if (val('opt-author') !== undefined) options.author = val('opt-author');
  if (val('opt-subject') !== undefined) options.subject = val('opt-subject');
  if (val('opt-keywords') !== undefined) options.keywords = val('opt-keywords');
  if (val('opt-creator') !== undefined) options.creator = val('opt-creator');
  if (val('opt-producer') !== undefined) options.producer = val('opt-producer');
  if (val('opt-creation-date') !== undefined) options.creationDate = val('opt-creation-date');
  if (val('opt-signature') !== undefined) options.signature = val('opt-signature');
  if (val('opt-sign-target') !== undefined) options.signTarget = val('opt-sign-target');
  if (val('opt-sign-mode') !== undefined) options.signatureMode = val('opt-sign-mode');
  if (val('opt-sign-position') !== undefined) options.signPosition = val('opt-sign-position');
  if (val('opt-sign-pages') !== undefined) options.signPages = val('opt-sign-pages');
  if (val('opt-sign-text-size') !== undefined) options.signTextSize = val('opt-sign-text-size');
  if (val('opt-sign-image-width') !== undefined) options.signImageWidth = val('opt-sign-image-width');

  if (activeTool.id === 'protect') {
    const password = val('opt-protect-password') || ''; const confirmation = val('opt-protect-confirm') || '';
    if (!password.trim()) { showToast('Enter a password to protect the PDF.', 'error'); return; }
    if (password !== confirmation) { showToast('Passwords do not match.', 'error'); return; }
    options.password = password;
  }
  if (activeTool.id === 'unlock') options.password = val('opt-unlock-password') || '';
  if (activeTool.id === 'esign') {
    if (options.signPosition === 'custom') { options.signXRatio = Number(val('opt-sign-x-ratio')); options.signYRatio = Number(val('opt-sign-y-ratio')); }
    if (options.signatureMode === 'image') {
      const signatureFile = document.getElementById('opt-sign-image')?.files?.[0];
      if (!signatureFile || !['image/png', 'image/jpeg'].includes(signatureFile.type)) { showToast('Choose a PNG or JPEG signature image.', 'error'); return; }
      options.signatureImage = signatureFile; options.signatureImageType = signatureFile.type;
    } else if (options.signatureMode === 'draw') {
      const canvas = document.getElementById('signature-pad');
      if (!canvas?.dataset.hasSignature) { showToast('Draw your signature first.', 'error'); return; }
      const base64 = canvas.toDataURL('image/png').split(',')[1]; const binary = atob(base64);
      options.signatureImage = Uint8Array.from(binary, character => character.charCodeAt(0)); options.signatureImageType = 'image/png';
    } else { options.signatureText = options.signature || ''; }
  }
  if (val('opt-level') !== undefined) options.level = val('opt-level');
  if (val('opt-ocr-lang') !== undefined) options.ocrLang = val('opt-ocr-lang');
  if (val('opt-ai-provider') !== undefined) options.aiProvider = val('opt-ai-provider');
  if (val('opt-summary-length') !== undefined) options.summaryLength = val('opt-summary-length');
  if (val('opt-ai-ocr-lang') !== undefined) options.ocrLang = val('opt-ai-ocr-lang');
  if (val('opt-translate-ocr-lang') !== undefined) options.ocrLang = val('opt-translate-ocr-lang');
  if (val('opt-translate-source') !== undefined) options.sourceLanguage = val('opt-translate-source');
  if (val('opt-translate-target') !== undefined) options.targetLanguage = val('opt-translate-target');
  if (val('opt-ai-key') !== undefined) { options.apiKey = val('opt-ai-key'); if (options.apiKey) localStorage.setItem('kitapdf_ai_key', options.apiKey); }
  
  if (['ai-summary', 'translate-pdf'].includes(activeTool.id)) {
    const usesHostedProvider = activeTool.id === 'translate-pdf' || options.aiProvider !== 'local';
    if (usesHostedProvider && !document.getElementById('opt-ai-consent')?.checked) { showToast('Confirm that extracted PDF text may be sent to the selected AI provider.', 'error'); return; }
  }

  if (activeTool.directEditor) {
    options.text = document.getElementById('direct-textarea').value;
    if (!options.text.trim()) { showToast('Text cannot be empty!', 'error'); return; }
  }

  const btn = document.getElementById('process-btn');
  const spinner = document.getElementById('btn-spinner');
  const label = document.getElementById('btn-label');

  const isInteractive = ['organize-pages', 'split'].includes(activeTool.id);

  if (!isInteractive) {
    btn.disabled = true; spinner.classList.remove('hidden'); label.textContent = 'Processing...';
    updateProgress(0); document.getElementById('progress-wrapper').classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
    document.getElementById('progress-wrapper').classList.add('hidden');
  }
  
  document.getElementById('result-section').classList.add('hidden');
  trackEvent('tool_used', activeTool.id);

  try {
    const result = await activeTool.run({ files: uploadedFiles.map(f => ({ ...f, buffer: f.buffer.slice(0) })), options, onProgress: (pct) => updateProgress(pct) });
    latestResult = result;
    updateProgress(100);
    const sizeKB = (result.bytes.byteLength / 1024).toFixed(2);
    let metaText = `${result.name} (${sizeKB} KB)`;
    if (activeTool.id === 'merge') metaText = `${uploadedFiles.length} PDF files merged into ${sizeKB} KB`;
    else if (activeTool.id === 'compress' && uploadedFiles[0]) {
      const origKB = (uploadedFiles[0].size / 1024).toFixed(2);
      const saved = Math.max(0, Math.round((1 - result.bytes.byteLength / uploadedFiles[0].size) * 100));
      metaText = `Compressed from ${origKB} KB to ${sizeKB} KB (${saved}% saved)`;
    }

    document.getElementById('result-meta').textContent = metaText;
    document.getElementById('result-section').classList.remove('hidden');
    trackEvent('tool_success', activeTool.id);
    showToast('Document processed successfully!', 'success');
    if (document.getElementById('auto-download').checked) downloadResult();
  } catch (err) {
    showToast('Failed: ' + err.message, 'error'); trackEvent('tool_error', activeTool.id);
  } finally {
    if (!isInteractive) {
      btn.disabled = false; spinner.classList.add('hidden'); label.textContent = activeTool.title; document.getElementById('progress-wrapper').classList.add('hidden');
    } else {
      btn.classList.remove('hidden');
    }
  }
}

function updateProgress(pct) {
  const clamped = Math.min(100, Math.max(0, pct || 0));
  document.getElementById('progress-bar').style.width = `${clamped}%`;
  document.getElementById('progress-pct').textContent = `${Math.round(clamped)}%`;
}

function downloadResult() {
  if (!latestResult) return;
  const blob = new Blob([latestResult.bytes], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = latestResult.name || 'result.pdf';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function toggleDarkMode() {
  const isDark = document.documentElement.classList.toggle('dark');
  localStorage.setItem('kitapdf_theme', isDark ? 'dark' : 'light');
  const btn = document.getElementById('dark-mode-btn');
  if (btn) btn.textContent = isDark ? '☀️' : '🌙';
}

initApp();

window.filterCategory = filterCategory;
window.openTool = openTool;
window.goHome = goHome;
window.runTool = runTool;
window.downloadResult = downloadResult;
window.toggleDarkMode = toggleDarkMode;
window.removeFile = removeFile;
window.clearWorkspaceFiles = clearWorkspaceFiles;
window.moveFile = moveFile;
