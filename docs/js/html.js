// Szablony, które same zabezpieczają tekst wstawiany do strony.
const zam = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const fmt = v => (v == null || v === false || v === true ? '' : Array.isArray(v) ? v.map(fmt).join('')
  : v.__html !== undefined ? v.__html : String(v).replace(/[&<>"']/g, z => zam[z]));
export const html = (cz, ...w) => ({ __html: cz.reduce((o, s, i) => o + s + (i < w.length ? fmt(w[i]) : ''), '') });
export const wstaw = (el, h) => { el.innerHTML = fmt(h); };

const rys = {
  dalej: '<path d="M6 4.5v15l12-7.5z"/>',
  kalendarz: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  lupa: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  polka: '<path d="M5 4.5v15M9.5 4.5v15M14 5l4.8 14.2"/>',
  zebatka: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  ptaszek: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wstecz: '<path d="M15 5l-7 7 7 7"/>',
  wdol: '<path d="m6 9.5 6 6 6-6"/>',
  krzyzyk: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  lista: '<path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.2 6.5h.1M4.2 12h.1M4.2 17.5h.1"/>',
  kosz: '<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13"/>',
  powtorz: '<path d="M5 11a7 7 0 0 1 12-4l2 2M19 4v5h-5M19 13a7 7 0 0 1-12 4l-2-2M5 20v-5h5"/>',
};
export const ik = n => html`<svg class="ik" viewBox="0 0 24 24" aria-hidden="true">${{ __html: rys[n] }}</svg>`;
