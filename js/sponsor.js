import { commerce } from './commerce.js';

export const SPONSOR_SLOTS = ['top', 'infeed', 'sidebar', 'result'];
let runtimeConfig = null;

// URL JSON Anda (Ganti USERNAME-ANDA jika sudah diupload nanti)
const DEFAULT_REMOTE_JSON = 'https://raw.githubusercontent.com/marwansetiawan/KitaPDF-Desktop/main/sponsor.json';

// JIKA JSON GAGAL DIMUAT, IKLAN INI AKAN TAMPIL OTOMATIS (SMARTLINK ADSTERRA)
const FALLBACK_CONFIG = {
  active: true,
  global: { url: "https://asiafilm.org/4/5b7e60ac77944afcc8c5c20a3b0adf06" },
  slots: {
    top: { title: "Tautan Sponsor & Rekomendasi Mitra", description: "Dukung pengembangan KitaPDF secara gratis dengan mengunjungi tautan sponsor.", label: "Buka Sponsor" },
    infeed: { title: "Butuh Layanan Cetak Dokumen?", description: "Dapatkan diskon 20% untuk cetak dokumen online. Cek tautan sponsor kami.", label: "Lihat Promo" },
    sidebar: { title: "Butuh hiburan atau penawaran menarik?", description: "Buka tautan sponsor resmi di tab baru tanpa mengganggu ruang kerja PDF Anda.", label: "Buka Sponsor" },
    result: { title: "Dukung KitaPDF Gratis", description: "File Anda aman diproses lokal. Kunjungi tautan sponsor kami jika ingin mendukung aplikasi ini.", label: "Buka Sponsor" }
  }
};

export function getSponsorConfig() {
  if (runtimeConfig) return runtimeConfig;
  const savedUrl = localStorage.getItem('kitapdf_remote_sponsor_url') || DEFAULT_REMOTE_JSON;
  return { remoteJsonUrl: savedUrl };
}

export async function syncRemoteSponsor() {
  const cfg = getSponsorConfig();
  
  // Pasang Fallback dulu biar langsung muncul
  runtimeConfig = FALLBACK_CONFIG;

  if (!cfg.remoteJsonUrl || !cfg.remoteJsonUrl.startsWith('http')) return;

  try {
    const url = cfg.remoteJsonUrl + (cfg.remoteJsonUrl.includes('?') ? '&' : '?') + '_t=' + Date.now();
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('Gagal fetch');
    const data = await res.json();
    if (data && typeof data === 'object' && data.active !== false) {
      runtimeConfig = data;
    }
  } catch (err) {
    console.warn('Gagal memuat JSON, menggunakan iklan cadangan.', err);
  }
}

export function applySponsors() {
  if (commerce.isNoAdsActive() || !runtimeConfig || runtimeConfig.active === false) {
    SPONSOR_SLOTS.forEach(id => document.getElementById(`sponsor-wrapper-${id}`)?.classList.add('hidden'));
    return;
  }

  const globalCfg = runtimeConfig.global || {};
  const slots = runtimeConfig.slots || {};

  SPONSOR_SLOTS.forEach(slotId => {
    const wrapper = document.getElementById(`sponsor-wrapper-${slotId}`);
    if (!wrapper) return;

    const slot = slots[slotId] || {};
    if (slot.active === false) {
      wrapper.classList.add('hidden');
      return;
    }

    wrapper.classList.remove('hidden');
    const link = slot.link || globalCfg.url || 'https://asiafilm.org/4/5b7e60ac77944afcc8c5c20a3b0adf06';
    const title = slot.title || 'Rekomendasi Mitra Sponsor KitaPDF';
    const desc = slot.description || 'Dukung pengembangan KitaPDF tetap 100% gratis.';
    const label = slot.label || 'Buka Sponsor';

    if (slot.type === 'image' || slot.image) {
      const maxH = slot.height ? `max-height:${slot.height}px;` : 'max-height:250px;';
      wrapper.innerHTML = `
        <div class="w-full flex flex-col items-center gap-1">
          <span class="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-1">Sponsor</span>
          <a href="${link}" target="_blank" class="block w-full rounded-xl overflow-hidden border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:shadow-md transition">
            <img src="${slot.image}" alt="Sponsor" class="sponsor-img object-contain" style="width:100%; ${maxH}" />
          </a>
        </div>
      `;
      return;
    }

    if (slotId === 'top') {
      wrapper.innerHTML = `
        <div class="w-full flex flex-col items-center">
          <span class="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-1">Sponsor</span>
          <a href="${link}" target="_blank" class="w-full rounded-2xl border border-gray-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 hover:shadow-md hover:border-amber-300 transition group">
            <div class="flex items-center gap-3 text-center sm:text-left">
              <div class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></svg>
              </div>
              <div>
                <p class="text-xs sm:text-sm font-bold text-gray-800 dark:text-slate-100 group-hover:text-amber-600 transition-colors">${title}</p>
                <p class="text-[11px] text-gray-500">${desc}</p>
              </div>
            </div>
            <span class="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 group-hover:bg-amber-600 text-white text-xs font-bold transition-colors">${label} ↗</span>
          </a>
        </div>
      `;
    } else if (slotId === 'infeed') {
      wrapper.innerHTML = `
        <a href="${link}" target="_blank" class="w-full flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-r from-amber-50/90 via-white to-amber-50/90 dark:from-slate-900 dark:via-slate-800/90 dark:to-slate-900 shadow-sm my-2 hover:shadow-md hover:border-amber-400 transition group">
          <div class="flex items-center gap-3 text-center sm:text-left">
            <span class="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold uppercase tracking-wider shrink-0 group-hover:bg-amber-500 group-hover:text-white transition-colors">Sponsor</span>
            <div>
              <p class="text-xs sm:text-sm font-bold text-gray-900 dark:text-white">${title}</p>
              <p class="text-[11px] text-gray-500 dark:text-slate-400">${desc}</p>
            </div>
          </div>
          <span class="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 group-hover:bg-amber-600 text-white text-xs font-bold transition-colors">${label} →</span>
        </a>
      `;
    } else if (slotId === 'sidebar') {
      wrapper.innerHTML = `
        <div class="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200/80 dark:border-slate-800 p-4 shadow-sm flex flex-col items-center">
          <span class="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-2">Sponsor</span>
          <a href="${link}" target="_blank" class="w-full rounded-xl border border-gray-100 dark:border-slate-700 bg-[#F5F5FA] dark:bg-slate-800/70 flex flex-col items-center justify-center p-5 text-center space-y-2.5 hover:shadow-md hover:border-gray-300 transition group">
            <span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">Mitra Sponsor</span>
            <p class="text-xs font-bold text-gray-800 dark:text-white">${title}</p>
            <p class="text-[11px] text-gray-500">${desc}</p>
            <span class="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gray-900 group-hover:bg-black text-white text-xs font-bold mt-1 transition-colors">${label} ↗</span>
          </a>
        </div>
      `;
    } else {
      wrapper.innerHTML = `
        <div class="w-full flex flex-col items-center">
          <span class="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-1">Sponsor</span>
          <a href="${link}" target="_blank" class="w-full rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 flex flex-col items-center justify-center p-4 text-center shadow-sm space-y-2.5 hover:shadow-md hover:border-emerald-400 transition group">
            <p class="text-xs font-extrabold text-gray-800 dark:text-white">${title}</p>
            <p class="text-[11px] text-gray-500 leading-relaxed">${desc}</p>
            <span class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 group-hover:bg-amber-600 text-white text-xs font-bold transition-colors">${label} ↗</span>
          </a>
        </div>
      `;
    }
  });
}
