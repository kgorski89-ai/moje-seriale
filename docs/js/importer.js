// Import z eksportu Trakt (ZIP z plikami JSON). Rodzaj danych poznajemy po ich budowie,
// a nazwy plików są tylko podpowiedzią, bo Trakt może je zmienić.
import { S, teraz, zapisz, zapewnijWpis, wpis } from './store.js';
import { znajdzPoZewnetrznymId, zImdb, znajdzTytul } from './tmdb.js';
import { ocenaZTrakt } from './logic.js';

export async function rozpakuj(plik) {
  const buf = await plik.arrayBuffer();
  const v = new DataView(buf);
  if (buf.byteLength < 22 || v.getUint16(0, true) !== 0x4b50) return [{ nazwa: plik.name, tekst: new TextDecoder().decode(buf) }];
  let k = buf.byteLength - 22;
  while (k >= 0 && v.getUint32(k, true) !== 0x06054b50) k--;
  if (k < 0) throw new Error('Plik ZIP jest uszkodzony. Pobierz go jeszcze raz.');
  const ile = v.getUint16(k + 10, true);
  let p = v.getUint32(k + 16, true);
  const wynik = [];
  for (let i = 0; i < ile; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Nie umiem odczytać tego pliku ZIP.');
    const metoda = v.getUint16(p + 10, true), rozm = v.getUint32(p + 20, true);
    const dlN = v.getUint16(p + 28, true), dlE = v.getUint16(p + 30, true), dlK = v.getUint16(p + 32, true);
    const lok = v.getUint32(p + 42, true);
    const nazwa = new TextDecoder().decode(new Uint8Array(buf, p + 46, dlN));
    p += 46 + dlN + dlE + dlK;
    if (!/\.json$/i.test(nazwa)) continue;
    const start = lok + 30 + v.getUint16(lok + 26, true) + v.getUint16(lok + 28, true);
    const dane = new Blob([new Uint8Array(buf, start, rozm)]);
    if (metoda !== 0 && metoda !== 8) throw new Error('Nieobsługiwany rodzaj kompresji w pliku ZIP.');
    const tekst = metoda === 0 ? await dane.text()
      : await new Response(dane.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    wynik.push({ nazwa, tekst });
  }
  return wynik;
}

const sek = d => { const t = Date.parse(d); return Number.isFinite(t) ? Math.floor(t / 1000) : 0; };
const kluczIds = (x) => x.ids?.trakt ?? x.ids?.tmdb ?? x.ids?.imdb ?? x.ids?.slug ?? `${x.title}/${x.year}`;

export function rozpoznaj(pliki) {
  const r = { tv: new Map(), movie: new Map(), listy: new Map(), nieznane: [] };
  const poz = (typ, x) => {
    const k = String(kluczIds(x));
    if (!r[typ].has(k)) r[typ].set(k, { typ, ids: x.ids ?? {}, title: x.title, year: x.year ?? null, seen: {}, plays: 0, historia: 0, ts: 0, ocena: null, chce: false, porzucony: false });
    return r[typ].get(k);
  };
  const odc = (s, sezon, numer, ts) => {
    if (sezon == null || numer == null) return;
    const m = (s.seen[sezon] ??= {});
    m[numer] = Math.max(m[numer] ?? 0, ts);
  };
  const nazwyList = new Map();

  for (const { nazwa, tekst } of pliki) {
    let dane;
    try { dane = JSON.parse(tekst); } catch { r.nieznane.push(nazwa); continue; }
    const plik = nazwa.split('/').pop().replace(/\.json$/i, '').toLowerCase();
    if (/collection/.test(plik)) continue;
    let uzyte = false;
    for (const x of Array.isArray(dane) ? dane : [dane]) {
      if (!x || typeof x !== 'object') continue;
      const typ = x.movie ? 'movie' : x.show ? 'tv' : null;
      if (!typ) {
        if (x.name && x.ids) { nazwyList.set(String(x.ids.trakt), x.name); nazwyList.set(x.ids.slug, x.name); uzyte = true; }
        continue;
      }
      const tylkoTytul = !x.episode && !x.season;
      if (x.rating && x.rated_at) {
        if (tylkoTytul) poz(typ, x[x.movie ? 'movie' : 'show']).ocena = ocenaZTrakt(x.rating);
        uzyte = true;
      } else if (x.watched_at) {
        const t = poz(typ, x.movie ?? x.show);
        if (typ === 'movie') { t.historia++; t.ts = Math.max(t.ts, sek(x.watched_at)); } else if (x.episode) odc(t, x.episode.season, x.episode.number, sek(x.watched_at));
        uzyte = true;
      } else if (x.plays || x.last_watched_at) {
        const t = poz(typ, x.movie ?? x.show);
        t.ts = Math.max(t.ts, sek(x.last_watched_at));
        if (typ === 'movie') t.plays = Math.max(t.plays, x.plays ?? 1);
        for (const s of x.seasons ?? []) for (const e of s.episodes ?? []) if (e.plays !== 0) odc(t, s.number, e.number, sek(e.last_watched_at ?? x.last_watched_at));
        uzyte = true;
      } else if (/dropped/.test(plik)) {
        if (typ === 'tv' && tylkoTytul) poz(typ, x.show).porzucony = true;
        uzyte = true;
      } else if (/hidden/.test(plik)) {
        uzyte = true;
      } else if (x.listed_at) {
        // Odcinek lub sezon na liście liczymy jako cały serial.
        const t = poz(typ, x.movie ?? x.show);
        if (/watchlist/.test(plik)) t.chce = true;
        else { if (!r.listy.has(plik)) r.listy.set(plik, new Set()); r.listy.get(plik).add(t); }
        uzyte = true;
      }
    }
    if (!uzyte && !(Array.isArray(dane) && !dane.length)) r.nieznane.push(nazwa);
  }

  const ladna = plik => {
    if (/favorites/.test(plik)) return 'Ulubione';
    const rdzen = plik.replace(/^lists?[-_]/, '').replace(/^list[-_]/, '');
    for (const [k, n] of nazwyList) if (k && (rdzen === k || rdzen.startsWith(`${k}-`) || rdzen.endsWith(`-${k}`))) return n;
    const t = rdzen.replace(/^\d+[-_]/, '').replace(/[-_]+/g, ' ').trim();
    return t ? t[0].toUpperCase() + t.slice(1) : 'Lista z Trakt';
  };
  r.listy = [...r.listy].map(([plik, zb]) => ({ nazwa: ladna(plik), pozycje: [...zb] }));
  return r;
}

export async function importuj(pliki, postep = () => {}) {
  const czesci = [];
  for (const p of pliki) czesci.push(...await rozpakuj(p));
  const r = rozpoznaj(czesci);
  const wszystkie = [...r.tv.values(), ...r.movie.values()];
  if (!wszystkie.length) {
    throw new Error(`Nie znalazłem w tym pliku historii z Trakt.${r.nieznane.length ? ` Nierozpoznane: ${r.nieznane.slice(0, 5).join(', ')}` : ''}`);
  }
  const wynik = { seriale: 0, odcinki: 0, filmy: 0, obserwowane: 0, oceny: 0, listy: 0, pominiete: [], nieznane: r.nieznane };

  for (const [i, x] of wszystkie.entries()) {
    let id = x.ids.tmdb;
    if (!id) { try { id = await znajdzPoZewnetrznymId(x.ids, x.typ); } catch { /* trafi na listę pominiętych */ } }
    if (!id) { wynik.pominiete.push(`${x.title}${x.year ? ` (${x.year})` : ''}`); continue; }
    x.id = Number(id);
    const w = zapewnijWpis(x.typ, x.id, { title: x.title, year: x.year });
    if (x.typ === 'tv') {
      let bylo = false;
      for (const [s, eps] of Object.entries(x.seen)) for (const [e, ts] of Object.entries(eps)) {
        const m = (w.seen[s] ??= {});
        m[e] = Math.max(m[e] ?? 0, ts);
        wynik.odcinki++; bylo = true;
      }
      if (bylo) { wynik.seriale++; if (!w.status || w.status === 'planned') w.status = 'watching'; }
      if (x.porzucony) w.status = 'dropped';
    } else if (x.plays || x.historia) {
      wynik.filmy++;
      w.status = 'watched';
      w.plays = Math.max(w.plays ?? 1, x.plays, x.historia);
      w.seenAt = Math.max(w.seenAt ?? 0, x.ts);
    }
    if (x.chce && !w.status) { w.status = 'planned'; wynik.obserwowane++; }
    if (x.ocena) { wynik.oceny++; w.rating ??= x.ocena; }
    if (i % 25 === 0) postep(i, wszystkie.length);
  }

  for (const { nazwa, pozycje } of r.listy) {
    let l = S.user.lists.find(y => y.name === nazwa);
    if (!l) { l = { id: nowyIdListy(), name: nazwa, items: [] }; S.user.lists.push(l); }
    for (const x of pozycje) if (x.id && !l.items.includes(`${x.typ}:${x.id}`)) l.items.push(`${x.typ}:${x.id}`);
    wynik.listy++;
  }
  // Wpis bez statusu, oceny i listy nic nie wnosi.
  for (const x of wszystkie) if (x.id) usunPusty(x.typ, x.id);
  await zapisz();
  return wynik;
}

// ───────── Lista z IMDb (plik CSV) albo wklejone tytuły ─────────

// Pola w cudzysłowach mogą zawierać przecinki, cudzysłowy i nowe linie.
function zCsv(tekst) {
  const wiersze = [[]];
  let pole = '', cytat = false;
  const koniec = () => { wiersze.at(-1).push(pole); pole = ''; };
  for (let i = 0; i < tekst.length; i++) {
    const z = tekst[i];
    if (cytat) { if (z !== '"') pole += z; else if (tekst[i + 1] === '"') { pole += z; i++; } else cytat = false; }
    else if (z === '"') cytat = true;
    else if (z === ',') koniec();
    else if (z === '\n') { koniec(); wiersze.push([]); }
    else if (z !== '\r') pole += z;
  }
  koniec();
  return wiersze;
}

// Numer IMDb bierzemy z kolumny „Const”, a gdy jej nie ma, z dowolnego miejsca w wierszu.
export function pozycjeImdb(tekst) {
  const wiersze = zCsv(tekst), kolumna = n => wiersze[0].findIndex(x => x.trim().toLowerCase() === n);
  const [nr, tytul, rok] = ['const', 'title', 'year'].map(kolumna);
  const poz = new Map();
  for (const w of wiersze) {
    const id = (nr >= 0 ? w[nr] ?? '' : w.join(' ')).match(/\btt\d{7,}\b/)?.[0];
    if (id && !poz.has(id)) poz.set(id, w[tytul] ? `${w[tytul]}${w[rok] ? ` (${w[rok]})` : ''}` : id);
  }
  return [...poz].map(([id, nazwa]) => ({ id, nazwa }));
}

// Wklejone tytuły, po jednym w wierszu: „Spartacus 2010”, „Shame (2011) film”, „- Oz”.
export function pozycjeTekst(tekst) {
  const poz = new Map(), najdalej = new Date().getFullYear() + 3;
  for (const w of tekst.split(/\r?\n/)) {
    const nazwa = w.replace(/^\s*[-–•*]\s+/, '').trim();
    if (!nazwa || poz.has(nazwa.toLowerCase())) continue;
    const m = nazwa.match(/^(.+?)[\s,;(]+((?:19|20)\d{2})(?:\s*[-–]\s*\d{0,4})?\)?[\s,;]*(film|serial)?$/i);
    const zRokiem = m && Number(m[2]) <= najdalej;
    poz.set(nazwa.toLowerCase(), { nazwa, tytul: zRokiem ? m[1] : nazwa, rok: zRokiem ? Number(m[2]) : null, typ: zRokiem && m[3] ? (m[3].toLowerCase() === 'film' ? 'movie' : 'tv') : null });
  }
  return [...poz.values()];
}

export async function importujImdb(plik, cel, postep) {
  const poz = pozycjeImdb(await plik.text());
  if (!poz.length) throw new Error('W tym pliku nie ma tytułów z IMDb. Wybierz plik CSV pobrany z IMDb.');
  return naListe(poz, cel, postep);
}

// Filmów dla dorosłych szukamy tylko wśród wklejonych tytułów i dopiero, gdy nie ma zwykłego.
const zWpisu = async p => await znajdzTytul(p.tytul, p.rok, p.typ) ?? znajdzTytul(p.tytul, p.rok, p.typ, true);

// Cel to wybrana lista (id) albo nazwa nowej. Statusów i ocen nie zmieniamy.
export async function naListe(poz, { id, nazwa }, postep = () => {}) {
  const znalezione = [], pominiete = [];
  // Najpierw szukamy wszystkiego, a zapisujemy na końcu, żeby przerwany import nie zostawił połowy listy.
  for (let i = 0; i < poz.length; i += 8) {
    const czesc = poz.slice(i, i + 8);
    const wyniki = await Promise.all(czesc.map(p => (p.id ? zImdb(p.id) : zWpisu(p)).catch(e => { if (['SIEC', 'KLUCZ'].includes(e.kod)) throw e; return null; })));
    wyniki.forEach((x, j) => { if (x) znalezione.push(x); else pominiete.push(czesc[j].nazwa); });
    postep(Math.min(i + 8, poz.length), poz.length);
  }
  if (!znalezione.length) return { id: null, nazwa, dodane: 0, byly: 0, pominiete };
  const male = t => t.trim().toLocaleLowerCase('pl');
  let l = S.user.lists.find(x => x.id === id) ?? S.user.lists.find(x => male(x.name) === male(nazwa));
  if (!l) { l = { id: nowyIdListy(), name: nazwa, items: [] }; S.user.lists.push(l); }
  let dodane = 0;
  for (const x of znalezione) {
    const k = `${x.typ}:${x.id}`;
    if (l.items.includes(k)) continue;
    zapewnijWpis(x.typ, x.id, x); l.items.push(k); dodane++;
  }
  if (dodane) await zapisz();
  return { id: l.id, nazwa: l.name, dodane, byly: znalezione.length - dodane, pominiete };
}

export const nowyIdListy = () => `${teraz().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function usunPusty(typ, id) {
  const w = wpis(typ, id);
  if (!w || w.status || w.rating || w.note) return;
  if (S.user.lists.some(l => l.items.includes(`${typ}:${id}`))) return;
  delete (typ === 'tv' ? S.user.shows : S.user.movies)[id];
}
