class OrganizePDFVisualizer {
  constructor(pdfBuffer) {
    this.pdfBuffer = pdfBuffer;
    this.pdfDoc = null;
    this.pages = []; 
    this.savePromise = new Promise((resolve) => { this.resolveSave = resolve; });
  }

  async initialize() {
    this.createUI();
    const loadingTask = window.pdfjsLib.getDocument({ data: new Uint8Array(this.pdfBuffer.slice(0)) });
    this.pdfDoc = await loadingTask.promise;
    
    for (let i = 0; i < this.pdfDoc.numPages; i++) {
      this.pages.push({ originalIndex: i, rotation: 0, deleted: false });
    }

    this.renderGridDOM();
    this.setupEventListeners();
  }

  waitForSave() { return this.savePromise; }

  createUI() {
    const container = document.getElementById('ws-options');
    container.innerHTML = `
      <div class="org-ui bg-[#f3f4f6] dark:bg-slate-900 p-6 rounded-xl border border-gray-300 dark:border-slate-700">
        <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
          <div>
            <h3 class="text-lg font-bold text-gray-800 dark:text-white">Visual Page Organizer</h3>
            <p class="text-xs text-gray-500 dark:text-slate-400 mt-1">Drag & drop untuk ubah urutan. Klik ikon untuk putar atau hapus.</p>
          </div>
          <button id="org-save-btn" class="px-6 py-2.5 bg-brand-red text-white font-bold rounded-lg shadow-md hover:bg-red-700 transition w-full sm:w-auto flex items-center justify-center gap-2">
            <span>Save & Organize</span>
          </button>
        </div>
        <div id="org-grid" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 min-h-[300px]">
          <div class="col-span-full flex flex-col items-center justify-center py-10">
             <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-red mb-3"></div>
             <p class="text-gray-500 text-sm font-semibold">Menyiapkan halaman...</p>
          </div>
        </div>
      </div>
      <style>
        .org-page-item { cursor: grab; transition: transform 0.2s, opacity 0.2s; position: relative; }
        .org-page-item:active { cursor: grabbing; }
        .org-page-item.dragging { opacity: 0.3; transform: scale(0.95); }
        .org-page-item.deleted { opacity: 0.2; pointer-events: none; filter: grayscale(100%); }
        .org-thumb-container { aspect-ratio: 1 / 1.414; background-color: #e5e7eb; display: flex; align-items: center; justify-content: center; border-radius: 4px; overflow: hidden; }
        .dark .org-thumb-container { background-color: #1e293b; }
        .org-thumb-container canvas { width: 100%; height: 100%; object-fit: contain; transition: transform 0.3s ease; }
        .org-page-controls { position: absolute; bottom: 0; left: 0; right: 0; background: rgba(0,0,0,0.7); padding: 4px; display: flex; justify-content: space-around; opacity: 0; transition: opacity 0.2s; border-bottom-left-radius: 4px; border-bottom-right-radius: 4px; }
        .org-page-item:hover .org-page-controls { opacity: 1; }
        .org-page-controls button { color: white; background: none; border: none; cursor: pointer; font-size: 14px; padding: 4px; border-radius: 4px; }
        .org-page-controls button:hover { background: rgba(255,255,255,0.2); }
      </style>
    `;
  }

  renderGridDOM() {
    const grid = document.getElementById('org-grid');
    grid.innerHTML = ''; 

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;
          const stateIndex = parseInt(el.dataset.stateIndex);
          this.renderThumbnail(stateIndex, el);
          obs.unobserve(el); 
        }
      });
    }, { rootMargin: "200px" });

    for (let i = 0; i < this.pdfDoc.numPages; i++) {
      const div = document.createElement('div');
      div.className = 'org-page-item bg-white dark:bg-slate-800 p-2 rounded-lg shadow-sm border border-gray-200 dark:border-slate-700';
      div.draggable = true;
      div.dataset.stateIndex = i; 
      
      div.innerHTML = `
        <div class="relative">
          <div class="org-thumb-container" id="org-thumb-${i}">
            <span class="text-gray-400 text-[10px] text-center p-2">Memuat...</span>
          </div>
          <div class="org-page-controls">
            <button onclick="window.orgRotatePage(${i}, -90, event)" title="Putar Kiri">↺</button>
            <button onclick="window.orgRotatePage(${i}, 90, event)" title="Putar Kanan">↻</button>
            <button onclick="window.orgDeletePage(${i}, event)" title="Hapus">🗑️</button>
          </div>
          <span class="absolute top-1 left-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded pointer-events-none" id="org-label-${i}">${i + 1}</span>
        </div>
      `;
      
      grid.appendChild(div);
      observer.observe(div); 
    }
  }

  async renderThumbnail(stateIndex, domElement) {
    const container = domElement.querySelector('.org-thumb-container');
    const state = this.pages[stateIndex];
    
    try {
      const page = await this.pdfDoc.getPage(state.originalIndex + 1);
      const viewport = page.getViewport({ scale: 0.4 }); 
      
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      
      container.innerHTML = ''; 
      container.appendChild(canvas);
      this.applyRotationToDom(stateIndex);
    } catch (e) {
      container.innerHTML = '<span class="text-red-500 text-[10px] text-center">Gagal</span>';
    }
  }

  applyRotationToDom(stateIndex) {
    const container = document.getElementById(`org-thumb-${stateIndex}`);
    if (!container) return;
    const canvas = container.querySelector('canvas');
    const rotation = this.pages[stateIndex].rotation;
    if (canvas) {
      canvas.style.transform = `rotate(${rotation}deg)`;
      if (Math.abs(rotation) === 90 || Math.abs(rotation) === 270) {
        canvas.style.transform += ' scale(0.7)'; 
      }
    }
  }

  setupEventListeners() {
    const self = this;
    const grid = document.getElementById('org-grid');

    // Expose functions to global window so inline onclick works
    window.orgRotatePage = (stateIndex, deg, event) => {
      event.stopPropagation();
      self.pages[stateIndex].rotation = (self.pages[stateIndex].rotation + deg) % 360;
      self.applyRotationToDom(stateIndex);
    };

    window.orgDeletePage = (stateIndex, event) => {
      event.stopPropagation();
      const el = document.querySelector(`[data-state-index="${stateIndex}"]`);
      self.pages[stateIndex].deleted = !self.pages[stateIndex].deleted;
      
      if (self.pages[stateIndex].deleted) {
        el.classList.add('deleted');
        el.querySelector('.org-page-controls').style.display = 'none';
      } else {
        el.classList.remove('deleted');
        el.querySelector('.org-page-controls').style.display = 'flex';
      }
    };

    // Drag & Drop Logic
    let draggedItem = null;
    grid.addEventListener('dragstart', (e) => {
      draggedItem = e.target.closest('.org-page-item');
      if (!draggedItem) return;
      draggedItem.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    grid.addEventListener('dragend', () => {
      if (draggedItem) {
        draggedItem.classList.remove('dragging');
        draggedItem = null;
        this.updatePageOrderFromDOM();
      }
    });

    grid.addEventListener('dragover', (e) => {
      e.preventDefault();
      const afterElement = this.getDragAfterElement(grid, e.clientX, e.clientY);
      const draggable = document.querySelector('.dragging');
      if (!draggable) return;
      if (afterElement == null) {
        grid.appendChild(draggable);
      } else {
        grid.insertBefore(draggable, afterElement);
      }
    });

    document.getElementById('org-save-btn').addEventListener('click', async () => {
      this.updatePageOrderFromDOM();
      const activePages = this.pages.filter(p => !p.deleted);
      if (activePages.length === 0) {
        alert("Minimal harus ada 1 halaman yang tersisa!");
        return;
      }
      this.resolveSave(activePages);
    });
  }

  getDragAfterElement(container, x, y) {
    const draggableElements = [...container.querySelectorAll('.org-page-item:not(.dragging)')];
    return draggableElements.reduce((closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset: offset, element: child };
      } else {
        return closest;
      }
    }, { offset: Number.NEGATIVE_INFINITY }).element;
  }

  updatePageOrderFromDOM() {
    const domItems = Array.from(document.querySelectorAll('#org-grid .org-page-item'));
    const newPages = [];
    domItems.forEach(item => {
      const oldIndex = parseInt(item.dataset.stateIndex);
      newPages.push(this.pages[oldIndex]);
    });
    
    // Sinkronisasi ulang state array dan DOM attribute agar tidak error saat rotate/delete setelah di-drag
    this.pages = newPages;
    domItems.forEach((item, newIndex) => {
      item.dataset.stateIndex = newIndex;
      const thumbContainer = item.querySelector('.org-thumb-container');
      if(thumbContainer) thumbContainer.id = `org-thumb-${newIndex}`;
      
      const label = item.querySelector('span[id^="org-label-"]');
      if(label) label.id = `org-label-${newIndex}`;
      
      // Update onclick bindings
      item.querySelector('.org-page-controls button:nth-child(1)').setAttribute('onclick', `window.orgRotatePage(${newIndex}, -90, event)`);
      item.querySelector('.org-page-controls button:nth-child(2)').setAttribute('onclick', `window.orgRotatePage(${newIndex}, 90, event)`);
      item.querySelector('.org-page-controls button:nth-child(3)').setAttribute('onclick', `window.orgDeletePage(${newIndex}, event)`);
    });
  }
}

export default {
  id: 'organize-pages',
  title: 'Organize PDF',
  desc: 'Rearrange, rotate, and delete pages visually just like iLovePDF.',
  category: 'organize',
  multiple: false,
  accept: 'application/pdf',
  icon: '🗂️',
  async run({ files, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to organize.');
    onProgress(10);

    const visualizer = new OrganizePDFVisualizer(files[0].buffer);
    await visualizer.initialize();
    onProgress(40);

    const finalPages = await visualizer.waitForSave();
    onProgress(70);

    // Pindahkan destructuring ke dalam fungsi biar aman dari crash load library
    const { PDFDocument, degrees } = window.PDFLib;
    const srcDoc = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const newDoc = await PDFDocument.create();

    for (const pageState of finalPages) {
      const [copiedPage] = await newDoc.copyPages(srcDoc, [pageState.originalIndex]);
      if (pageState.rotation !== 0) {
        copiedPage.setRotation(degrees(pageState.rotation));
      }
      newDoc.addPage(copiedPage);
    }

    const bytes = await newDoc.save();
    onProgress(100);
    document.getElementById('ws-options').innerHTML = ''; 

    return { bytes, name: 'Organized_Document.pdf' };
  }
};
