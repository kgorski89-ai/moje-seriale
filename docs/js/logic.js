// Czysta logika: bez sieci i bez ekranu, dzięki czemu da się ją testować.
const dwa = n => String(n).padStart(2, '0');
export const dzis = (d = new Date()) => `${d.getFullYear()}-${dwa(d.getMonth() + 1)}-${dwa(d.getDate())}`;
export const plusDni = (data, n) => { const d = new Date(`${data}T12:00:00`); d.setDate(d.getDate() + n); return dzis(d); };
export const kod = (s, e) => `S${dwa(s)}E${dwa(e)}`;
export const odmien = (n, jeden, kilka, wiele) => {
  const d = n % 10, s = n % 100;
  return n === 1 ? jeden : d >= 2 && d <= 4 && !(s >= 12 && s <= 14) ? kilka : wiele;
};
export const ile = (n, a, b, c) => `${n.toLocaleString('pl-PL')} ${odmien(n, a, b, c)}`;

export const OCENY = [
  { v: 1, nazwa: 'Nie podoba mi się', krotko: 'Nie podoba się' },
  { v: 2, nazwa: 'Ani dobre, ani złe', krotko: 'Ani dobre, ani złe' },
  { v: 3, nazwa: 'Jest OK', krotko: 'Jest OK' },
  { v: 4, nazwa: 'Jest bardzo fajne', krotko: 'Bardzo fajne' },
];
// Trakt ocenia 1–10; przeliczamy na cztery stopnie.
export const ocenaZTrakt = n => (n >= 9 ? 4 : n >= 7 ? 3 : n >= 5 ? 2 : 1);

export const GATUNKI = {
  28: 'Akcja', 12: 'Przygodowy', 16: 'Animacja', 35: 'Komedia', 80: 'Kryminał', 99: 'Dokumentalny', 18: 'Dramat',
  10751: 'Familijny', 14: 'Fantasy', 36: 'Historyczny', 27: 'Horror', 10402: 'Muzyczny', 9648: 'Tajemnica',
  10749: 'Romans', 878: 'Sci-Fi', 10770: 'Film TV', 53: 'Thriller', 10752: 'Wojenny', 37: 'Western',
  10759: 'Akcja i przygoda', 10762: 'Dla dzieci', 10763: 'Informacyjny', 10764: 'Reality', 10765: 'Sci-Fi i fantasy',
  10766: 'Telenowela', 10767: 'Talk-show', 10768: 'Wojna i polityka',
};

// Odcinki bez specjalnych (sezon 0), w kolejności oglądania.
export const odcinki = c => (c?.seasons ?? []).filter(s => s.n > 0).flatMap(s => s.eps.map(e => ({ s: s.n, e: e.n, name: e.name, air: e.air, rt: e.rt })));
// Brak daty w zakończonym serialu oznacza zwykle lukę w bazie, a nie przyszłą premierę.
export const wyemitowany = (ep, c, d = dzis()) => (ep.air ? ep.air <= d : c.ended === true);
export const obejrzany = (w, s, e) => w?.seen?.[s]?.[e] !== undefined;

export function postep(w, c, d = dzis()) {
  const eps = odcinki(c);
  let wyem = 0, ob = 0, ostatni = -1, ts = 0;
  eps.forEach((x, i) => {
    const widz = obejrzany(w, x.s, x.e);
    if (wyemitowany(x, c, d) || widz) wyem++;
    if (widz) { ob++; ostatni = i; ts = Math.max(ts, w.seen[x.s][x.e]); }
  });
  const dalej = eps.slice(ostatni + 1);
  const nast = dalej.find(x => wyemitowany(x, c, d)) ?? null;
  const zapow = dalej.find(x => x.air && x.air > d) ?? null;
  const luki = eps.slice(0, Math.max(ostatni, 0)).filter(x => wyemitowany(x, c, d) && !obejrzany(w, x.s, x.e));
  const wyemitowane = eps.filter(x => x.air && x.air <= d);
  const stan = ob === 0 ? 'nowy' : nast ? 'trwa' : c.ended ? 'ukonczony' : 'biezacy';
  return { wyem, ob, nast, zapow, luki, ts, stan, zostalo: dalej.filter(x => wyemitowany(x, c, d)).length, ostatniaEmisja: wyemitowane.at(-1)?.air ?? null };
}

// Grupa, w której serial pokazuje się w bibliotece.
export function grupa(w, c, d = dzis()) {
  if (w.status !== 'watching') return w.status ?? 'bez';
  if (!c) return 'trwa';
  const p = postep(w, c, d);
  return p.stan === 'nowy' ? 'trwa' : p.stan;
}
export const GRUPY = {
  trwa: 'Oglądam', biezacy: 'Na bieżąco', ukonczony: 'Ukończone', planned: 'Obserwowane',
  paused: 'Wstrzymane', dropped: 'Porzucone', bez: 'Tylko na listach',
};

export function coDalej(user, cat, d = dzis()) {
  const teraz = [], dawno = [];
  const granica = new Date(`${plusDni(d, -120)}T00:00:00`).getTime() / 1000;
  for (const w of Object.values(user.shows)) {
    if (w.status !== 'watching') continue;
    const c = cat.get(`tv:${w.id}`);
    if (!c) continue;
    const p = postep(w, c, d);
    if (!p.nast) continue;
    const swiezy = p.nast.air && p.nast.air >= plusDni(d, -30);
    const klucz = Math.max(p.ts || w.addedAt || 0, swiezy ? new Date(`${p.nast.air}T00:00:00`).getTime() / 1000 : 0);
    (klucz >= granica ? teraz : dawno).push({ w, c, p, klucz });
  }
  const sort = (a, b) => b.klucz - a.klucz;
  return { teraz: teraz.sort(sort), dawno: dawno.sort(sort) };
}

// Premiery w przedziale dat; odcinki jednego serialu z tego samego dnia są łączone.
export function premiery(user, cat, od, doD) {
  const wynik = [];
  for (const w of Object.values(user.shows)) {
    if (!['watching', 'planned'].includes(w.status)) continue;
    const c = cat.get(`tv:${w.id}`);
    const dni = new Map();
    for (const x of odcinki(c)) if (x.air && x.air >= od && x.air <= doD) dni.set(x.air, [...(dni.get(x.air) ?? []), x]);
    for (const [data, eps] of dni) wynik.push({ typ: 'tv', data, w, eps });
  }
  for (const w of Object.values(user.movies)) {
    if (w.status !== 'planned') continue;
    const data = cat.get(`movie:${w.id}`)?.release ?? w.release;
    if (data && data >= od && data <= doD) wynik.push({ typ: 'movie', data, w });
  }
  return wynik.sort((a, b) => a.data.localeCompare(b.data) || a.w.title.localeCompare(b.w.title, 'pl'));
}

export function bezDaty(user, cat, d = dzis()) {
  const seriale = Object.values(user.shows).filter(w => {
    const c = cat.get(`tv:${w.id}`);
    if (!c || c.ended || !['watching', 'planned'].includes(w.status)) return false;
    return !odcinki(c).some(x => x.air && x.air > d) && (w.status === 'planned' ? !c.release : !postep(w, c, d).nast);
  });
  const filmy = Object.values(user.movies).filter(w => w.status === 'planned' && cat.has(`movie:${w.id}`) && !cat.get(`movie:${w.id}`).release);
  return [...seriale.map(w => ({ typ: 'tv', w })), ...filmy.map(w => ({ typ: 'movie', w }))].sort((a, b) => a.w.title.localeCompare(b.w.title, 'pl'));
}

const ostatnio = w => Math.max(0, ...Object.values(w.seen ?? {}).flatMap(s => Object.values(s)), w.seenAt ?? 0);
const srednia = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

// ───────── Polecenia ─────────
// Zasada: „jeśli lubię, to oglądam”. 80 ze 100 punktów zależy od oglądania,
// a brak oceny niczego nie obniża.
export const WAGI = { podobienstwo: 0.55, gatunki: 0.25, oceny: 0.10, widzowie: 0.10 };

// Jak bardzo tytuł mnie wciągnął: 1 = obejrzany w całości lub na bieżąco, poniżej zera = porzucony.
export function wciagniecie(typ, w, c, d = dzis()) {
  if (typ === 'movie') return w.status === 'watched' ? Math.min(1.5, 1 + 0.25 * ((w.plays || 1) - 1)) : 0;
  const n = Object.entries(w.seen ?? {}).reduce((x, [s, e]) => x + (s === '0' ? 0 : Object.keys(e).length), 0);
  if (w.status === 'dropped') return -0.5;
  if (!n) return 0;
  const p = c && postep(w, c, d);
  if (p && !p.nast) return 1;
  const czesc = p?.wyem ? p.ob / p.wyem : 0;
  const dawno = p?.ts > 0 && p.ts < new Date(`${plusDni(d, -120)}T00:00:00`).getTime() / 1000;
  // Najwyżej dwa odcinki i kilka miesięcy ciszy: spróbowane, nie wciągnęło.
  if (n <= 2 && czesc < 0.5 && dawno) return -0.25;
  return (0.4 + 0.6 * Math.min(1, Math.max(czesc, n / 20))) * (w.status === 'paused' ? 0.6 : 1);
}

// Seriale i filmy mają w TMDB częściowo inne gatunki; sprowadzamy je do wspólnych.
const WSPOLNE = { 10759: [28, 12], 10765: [878, 14], 10768: [10752] };
const gatunkiWspolne = x => [...new Set((x.genres ?? []).flatMap(g => WSPOLNE[g] ?? [g]))];

const wszystkieTytuly = user => [...Object.values(user.shows).map(w => ['tv', w]), ...Object.values(user.movies).map(w => ['movie', w])];
const doJedynki = g => { const max = Math.max(...Object.values(g).map(Math.abs), 1e-9); for (const k in g) g[k] /= max; return g; };

function godziny(typ, w, c) {
  if (typ === 'movie') return (w.runtime || c?.runtime || 105) / 60;
  const n = Object.values(w.seen ?? {}).reduce((x, e) => x + Object.keys(e).length, 0);
  return (Math.max(n, 1) * (c?.runtime || srednia(odcinki(c).map(e => e.rt).filter(Boolean)) || 42)) / 60;
}

// Ulubione gatunki według czasu oglądania. Pierwiastek pilnuje, by jeden długi serial nie zdominował reszty.
export function gustZOgladania(user, cat, d = dzis()) {
  const g = {};
  for (const [typ, w] of wszystkieTytuly(user)) {
    const c = cat.get(`${typ}:${w.id}`), v = wciagniecie(typ, w, c, d);
    if (v) for (const id of gatunkiWspolne(w)) g[id] = (g[id] ?? 0) + v * Math.sqrt(godziny(typ, w, c));
  }
  return doJedynki(g);
}

// Osobno gust z ocen. Bez ocen jest pusty, więc nie zmienia wyniku.
export function gustZOcen(user) {
  const g = {};
  for (const [, w] of wszystkieTytuly(user)) if (w.rating) for (const id of gatunkiWspolne(w)) g[id] = (g[id] ?? 0) + { 1: -1, 2: 0, 3: 0.5, 4: 1 }[w.rating];
  return doJedynki(g);
}

export const dopasowanie = (x, gust) => srednia(gatunkiWspolne(x).map(g => gust[g] ?? 0));

// Tytuły, do których szukamy podobnych: te, które wciągnęły, chętniej z ostatnich lat.
// Zestaw zmienia się codziennie. Pomijamy tylko te, przy których wprost jest „Nie podoba mi się”.
export function ziarna(user, typ, cat, ileMax = 12, d = dzis()) {
  const teraz = new Date(`${d}T12:00:00`).getTime() / 1000;
  const los = id => { let h = 7; for (const z of `${d}${id}`) h = (h * 31 + z.charCodeAt(0)) >>> 0; return h / 2 ** 32; };
  return Object.values(typ === 'tv' ? user.shows : user.movies)
    .filter(w => w.rating !== 1)
    .map(w => {
      const ts = ostatnio(w), lata = ts ? Math.max(0, teraz - ts) / 31557600 : 2;
      return { w, typ, waga: wciagniecie(typ, w, cat.get(`${typ}:${w.id}`), d) * (0.6 + 0.4 * 0.7 ** lata) };
    })
    .filter(z => z.waga > 0)
    .sort((a, b) => b.waga - a.waga)
    .slice(0, ileMax * 4)
    .map(z => ({ ...z, k: z.waga * (0.6 + 0.8 * los(z.w.id)) }))
    .sort((a, b) => b.k - a.k).slice(0, ileMax);
}

// pary: [{ ziarno, items }]
export function ulozPolecenia(user, cat, pary, typ, limit = 18, d = dzis()) {
  const gust = gustZOgladania(user, cat, d), oceny = gustZOcen(user);
  const moje = typ === 'tv' ? user.shows : user.movies;
  const pkt = new Map();
  for (const { ziarno, items } of pary) {
    items.forEach((x, i) => {
      if (moje[x.id]?.status || user.hidden[`${typ}:${x.id}`]) return;
      const v = ziarno.waga * (1 - i / 25);
      const p = pkt.get(x.id) ?? { x, suma: 0, naj: 0, bo: '' };
      p.suma += v;
      if (v > p.naj) { p.naj = v; p.bo = ziarno.w.title; }
      pkt.set(x.id, p);
    });
  }
  const max = Math.max(...[...pkt.values()].map(p => p.suma), 1e-9);
  return [...pkt.values()]
    .map(p => ({
      ...p.x, bo: p.bo,
      pkt: WAGI.podobienstwo * (p.suma / max) + WAGI.gatunki * dopasowanie(p.x, gust) + WAGI.oceny * dopasowanie(p.x, oceny)
        + WAGI.widzowie * (p.x.votes > 50 ? Math.min(1, Math.max(0, (p.x.vote - 5) / 4)) : 0.3),
    }))
    .sort((a, b) => b.pkt - a.pkt).slice(0, limit);
}

export function statystyki(user, cat) {
  const r = { odcinki: 0, seriale: 0, ukonczone: 0, filmy: 0, minSerial: 0, minFilm: 0, gatunki: {}, oceny: { 1: 0, 2: 0, 3: 0, 4: 0 }, najdluzej: [] };
  for (const w of Object.values(user.shows)) {
    if (w.rating) r.oceny[w.rating]++;
    const c = cat.get(`tv:${w.id}`);
    const czasy = new Map((c?.seasons ?? []).flatMap(s => s.eps.map(e => [`${s.n}/${e.n}`, e.rt])));
    const typowy = c?.runtime || srednia([...czasy.values()].filter(Boolean)) || 42;
    let min = 0, n = 0;
    for (const [s, eps] of Object.entries(w.seen ?? {})) for (const e in eps) { n++; min += czasy.get(`${s}/${e}`) || typowy; }
    if (!n) continue;
    r.seriale++; r.odcinki += n; r.minSerial += min;
    if (c && grupa(w, c) === 'ukonczony') r.ukonczone++;
    r.najdluzej.push({ id: w.id, title: w.title, min, n });
    for (const g of w.genres ?? []) r.gatunki[g] = (r.gatunki[g] ?? 0) + 1;
  }
  for (const w of Object.values(user.movies)) {
    if (w.rating) r.oceny[w.rating]++;
    if (w.status !== 'watched') continue;
    r.filmy++; r.minFilm += (w.runtime || cat.get(`movie:${w.id}`)?.runtime || 105) * (w.plays || 1);
    for (const g of w.genres ?? []) r.gatunki[g] = (r.gatunki[g] ?? 0) + 1;
  }
  r.najdluzej.sort((a, b) => b.min - a.min);
  return r;
}
