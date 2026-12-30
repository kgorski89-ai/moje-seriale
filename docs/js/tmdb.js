// Połączenie z bazą TMDB: wyszukiwanie, odcinki, premiery, dostępność.
import { TMDB, JEZYK, KRAJ } from './config.js';
import { S, zapiszKatalog, usunZKatalogu, zapisz, wpis } from './store.js';
import { dzis, DOPLATA, skrotDostepnosci, naPlatformach, ulozPlatformy, PROGI, naAntenie } from './logic.js';

export class BladTmdb extends Error {
  constructor(kod, tekst) { super(tekst); this.kod = kod; }
}

const czekaj = ms => new Promise(r => setTimeout(r, ms));

// Wiele pytań, ale najwyżej 8 naraz. Wyniki w kolejności listy; po przerwaniu brakuje tych, których nie zaczęto.
export async function poOsiem(lista, pytaj, trwa = () => true) {
  const kolejka = [...lista.entries()], wyniki = [];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (kolejka.length && trwa()) { const [i, x] = kolejka.shift(); wyniki[i] = await pytaj(x); }
  }));
  return wyniki.filter(x => x !== undefined);
}

export async function api(sciezka, parametry = {}, klucz = S.set.tmdbKey) {
  if (!klucz) throw new BladTmdb('BRAK_KLUCZA', 'Brakuje klucza TMDB.');
  const u = new URL(TMDB + sciezka, location.href);
  const p = { language: JEZYK, ...parametry };
  const naglowki = { accept: 'application/json' };
  if (klucz.length > 60) naglowki.Authorization = `Bearer ${klucz}`; else p.api_key = klucz;
  for (const [k, v] of Object.entries(p)) if (v != null) u.searchParams.set(k, v);
  for (let proba = 0; ; proba++) {
    let r;
    try { r = await fetch(u, { headers: naglowki }); }
    catch { throw new BladTmdb('SIEC', 'Brak połączenia z internetem.'); }
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status >= 500) && proba < 3) {
      await czekaj((Number(r.headers.get('retry-after')) || 2 ** proba) * 1000);
      continue;
    }
    if (r.status === 401) throw new BladTmdb('KLUCZ', 'TMDB nie przyjmuje tego klucza.');
    if (r.status === 404) throw new BladTmdb('NIE_MA', 'TMDB nie ma już tej pozycji.');
    throw new BladTmdb('INNY', `TMDB zwróciło błąd ${r.status}.`);
  }
}

const rok = d => (d ? Number(d.slice(0, 4)) : null);
const lacinski = t => /[a-ząćęłńóśźż]/i.test(t ?? '') || !/\p{L}/u.test(t ?? '');

// Krótki opis pozycji z wyników wyszukiwania i list.
export function skrot(x, typ = x.media_type) {
  const data = typ === 'tv' ? x.first_air_date : x.release_date;
  const lokalny = typ === 'tv' ? x.name : x.title;
  const oryg = typ === 'tv' ? x.original_name : x.original_title;
  return {
    typ, id: x.id, title: lokalny || oryg, year: rok(data), release: data || null,
    poster: x.poster_path ?? null, genres: x.genre_ids ?? [], overview: x.overview ?? '',
    vote: x.vote_average ?? 0, votes: x.vote_count ?? 0,
  };
}

function dostepnosc(wynik) {
  const p = wynik?.['watch/providers']?.results?.[KRAJ];
  if (!p) return null;
  const skroc = l => (l ?? []).map(x => ({ id: x.provider_id, name: x.provider_name, logo: x.logo_path }));
  return { abo: skroc([...(p.flatrate ?? []), ...(p.free ?? []), ...(p.ads ?? [])]), wyp: skroc(p.rent), kup: skroc(p.buy) };
}

async function uzupelnijPoAngielsku(sciezka, d, pole) {
  if (d.overview && lacinski(d[pole])) return;
  try {
    const en = await api(sciezka, { language: 'en-US' });
    d.overview ||= en.overview;
    if (!lacinski(d[pole])) d[pole] = en[pole];
  } catch { /* opis jest dodatkiem */ }
}

export async function pobierzSerial(id) {
  const d = await api(`/tv/${id}`, { append_to_response: 'watch/providers' });
  await uzupelnijPoAngielsku(`/tv/${id}`, d, 'name');
  const numery = (d.seasons ?? []).map(s => s.season_number);
  const sezony = [];
  for (let i = 0; i < numery.length; i += 20) {
    const czesc = numery.slice(i, i + 20);
    const r = await api(`/tv/${id}`, { append_to_response: czesc.map(n => `season/${n}`).join(',') });
    for (const n of czesc) {
      const s = r[`season/${n}`];
      if (!s?.episodes) continue;
      sezony.push({
        n, name: s.name,
        eps: s.episodes.map(e => ({ n: e.episode_number, name: e.name, air: e.air_date || null, rt: e.runtime ?? null })),
      });
    }
  }
  sezony.sort((a, b) => a.n - b.n);
  const c = {
    typ: 'tv', id, at: Date.now(), title: d.name, origTitle: d.original_name, overview: d.overview,
    poster: d.poster_path, backdrop: d.backdrop_path, year: rok(d.first_air_date), release: d.first_air_date || null,
    genres: (d.genres ?? []).map(g => g.id), ended: ['Ended', 'Canceled'].includes(d.status),
    canceled: d.status === 'Canceled', runtime: d.episode_run_time?.[0] ?? null,
    network: d.networks?.[0]?.name ?? null, seasons: sezony, prov: dostepnosc(d), vote: d.vote_average, votes: d.vote_count,
  };
  await zapiszKatalog(`tv:${id}`, c);
  przepisz('tv', id, c);
  return c;
}

// Typy premier w TMDB: 3 = kina, 2 = kina (ograniczona), 4 = internet, 6 = telewizja.
function premieraPL(d) {
  const lista = d.release_dates?.results?.find(r => r.iso_3166_1 === KRAJ)?.release_dates ?? [];
  const pierwsza = typy => lista.filter(x => typy.includes(x.type)).map(x => x.release_date.slice(0, 10)).sort()[0] ?? null;
  return { kino: pierwsza([2, 3]), online: pierwsza([4, 6]) };
}

export async function pobierzFilm(id) {
  const d = await api(`/movie/${id}`, { append_to_response: 'watch/providers,release_dates' });
  await uzupelnijPoAngielsku(`/movie/${id}`, d, 'title');
  const pl = premieraPL(d);
  const c = {
    typ: 'movie', id, at: Date.now(), title: d.title, origTitle: d.original_title, overview: d.overview,
    poster: d.poster_path, backdrop: d.backdrop_path, year: rok(d.release_date),
    release: pl.kino ?? pl.online ?? (d.release_date || null), online: pl.online, releasePL: Boolean(pl.kino || pl.online),
    genres: (d.genres ?? []).map(g => g.id), runtime: d.runtime || null, prov: dostepnosc(d),
    vote: d.vote_average, votes: d.vote_count,
  };
  await zapiszKatalog(`movie:${id}`, c);
  przepisz('movie', id, c);
  return c;
}

export const pobierz = (typ, id) => (typ === 'tv' ? pobierzSerial(Number(id)) : pobierzFilm(Number(id)));

// Tytuł, plakat i daty w bibliotece mają nadążać za katalogiem.
function przepisz(typ, id, c) {
  const w = wpis(typ, id);
  if (!w) return;
  Object.assign(w, { title: c.title, year: c.year, poster: c.poster, genres: c.genres });
  if (typ === 'tv') w.ended = c.ended; else { w.release = c.release; w.runtime = c.runtime; }
  zapisz({ zmianaUzytkownika: false });
}

const GODZ = 36e5, DOBA = 24 * GODZ;

function nieswieze(typ, w) {
  const c = S.cat.get(`${typ}:${w.id}`);
  if (!c) return true;
  const wiek = Date.now() - c.at;
  // Filtr platform w „Moje” ma być aktualny przede wszystkim dla tego, co dopiero chcę obejrzeć.
  if (w.status === 'planned' && wiek > 7 * DOBA) return true;
  if (typ === 'tv') {
    const aktywny = ['watching', 'planned'].includes(w.status) && !c.ended;
    return wiek > (aktywny ? 20 * GODZ : 30 * DOBA);
  }
  const swiezyFilm = w.status === 'planned' && (!c.release || c.release > dzis(new Date(Date.now() - 90 * DOBA)));
  return wiek > (swiezyFilm ? 2 * DOBA : 90 * DOBA);
}

export const sync = { trwa: false, zrobione: 0, razem: 0, bledy: 0 };

// Dociąga brakujące i nieświeże informacje. Można przerwać w dowolnej chwili – następnym razem dokończy.
export async function synchronizuj(postep = () => {}) {
  if (sync.trwa || !S.set.tmdbKey || !navigator.onLine) return;
  const kolejka = [
    ...Object.values(S.user.shows).filter(w => nieswieze('tv', w)).map(w => ['tv', w.id]),
    ...Object.values(S.user.movies).filter(w => nieswieze('movie', w)).map(w => ['movie', w.id]),
  ];
  Object.assign(sync, { trwa: true, zrobione: 0, razem: kolejka.length, bledy: 0 });
  let stop = false;
  try {
    const robotnik = async () => {
      while (kolejka.length && !stop) {
        const [typ, id] = kolejka.shift();
        try { await pobierz(typ, id); }
        catch (e) {
          if (['SIEC', 'KLUCZ'].includes(e.kod)) { stop = true; return; }
          sync.bledy++;
        }
        sync.zrobione++;
        postep();
      }
    };
    await Promise.all([1, 2, 3, 4].map(robotnik));
    await posprzataj();
  } finally {
    sync.trwa = false;
    postep();
  }
}

// Podglądane, ale nigdy niedodane tytuły znikają po 30 dniach.
async function posprzataj() {
  const stare = [];
  for (const [k, v] of S.cat) {
    const [typ, id] = k.split(':');
    if (typ === 'rec' ? Date.now() - v.at > 30 * DOBA : !wpis(typ, id) && Date.now() - v.at > 30 * DOBA) stare.push(k);
  }
  if (stare.length) await usunZKatalogu(stare);
}

export async function szukaj(q) {
  const r = await api('/search/multi', { query: q, include_adult: false });
  return r.results.filter(x => ['tv', 'movie'].includes(x.media_type)).map(x => skrot(x));
}

// Listy tytułów trzymamy w telefonie, żeby nie pytać TMDB przy każdym wejściu.
async function zapamietane(klucz, dni, wez) {
  const c = S.cat.get(`rec:${klucz}`);
  if (c && Date.now() - c.at < dni * DOBA) return c.items;
  const items = await wez();
  await zapiszKatalog(`rec:${klucz}`, { at: Date.now(), items });
  return items;
}
const bezOpisu = (x, typ) => ({ ...skrot(x, typ), overview: '' });

export const polecenia = (typ, id) => zapamietane(`${typ}:${id}`, 7,
  async () => (await api(`/${typ}/${id}/recommendations`)).results.map(x => bezOpisu(x, typ)));

// Platformy działające w Polsce.
export const platformy = () => zapamietane('platformy', 14, async () => {
  const r = await Promise.all(['tv', 'movie'].map(t => api(`/watch/providers/${t}`, { watch_region: KRAJ })));
  return ulozPlatformy(r.flatMap(x => x.results).map(x => ({ id: x.provider_id, name: x.provider_name, waga: x.display_priorities?.[KRAJ] ?? x.display_priority ?? 999 })));
});

function dostepnoscTytulu(typ, id) {
  const c = S.cat.get(`${typ}:${id}`);
  if (c && Date.now() - c.at < 7 * DOBA) return skrotDostepnosci(c.prov);
  return zapamietane(`gdzie:${typ}:${id}`, 7, async () => skrotDostepnosci(dostepnosc({ 'watch/providers': await api(`/${typ}/${id}/watch/providers`) })));
}

// Które z podanych tytułów są na wybranych platformach. Listy z TMDB tego nie mówią, więc pytamy o każdy tytuł osobno.
export async function dostepneNa(lista, wybrane, { naBlad = () => {}, trwa = () => true } = {}) {
  return poOsiem(lista, async x => {
    try { if (naPlatformach(await dostepnoscTytulu(x.typ, x.id), wybrane)) return `${x.typ}:${x.id}`; }
    catch (e) { if (e.kod !== 'NIE_MA') naBlad(e); }
  }, trwa);
}

// Osobne pytanie o platformy i osobne o tytuły za dopłatą, bo TMDB nie łączy ich jako „lub”.
function warunkiPlatform(wybrane) {
  const numery = wybrane.filter(x => x !== DOPLATA), w = [];
  if (numery.length) w.push({ watch_region: KRAJ, with_watch_providers: numery.join('|'), with_watch_monetization_types: 'flatrate|free|ads' });
  if (wybrane.includes(DOPLATA)) w.push({ watch_region: KRAJ, with_watch_monetization_types: 'rent|buy' });
  return w.length ? w : [{}];
}

// Popularne i dobrze oceniane tytuły z podanych gatunków lub słów kluczowych, po 60 z każdego okresu.
export async function odkryj(typ, { gatunki = [], slowa = [], bez = null, plat = [] }, okresy = []) {
  const data = typ === 'tv' ? 'first_air_date' : 'primary_release_date';
  const czesci = await Promise.all((okresy.length ? okresy : [{}]).flatMap(o => warunkiPlatform(plat).map(gdzie => {
    const p = {
      ...gdzie,
      with_genres: gatunki.join('|') || null, with_keywords: slowa.join('|') || null, without_genres: bez,
      'vote_average.gte': PROGI.ocena, 'vote_count.gte': PROGI.glosy[typ], sort_by: 'popularity.desc', include_adult: false,
      [`${data}.gte`]: o.od ? `${o.od}-01-01` : null,
    };
    return zapamietane(`odkryj:${typ}:${JSON.stringify([p, o.k])}`, 3, async () => {
      const strony = await Promise.all([1, 2, 3].map(page => api(`/discover/${typ}`, { ...p, [`${data}.lte`]: o.do ? `${o.do}-12-31` : dzis(), page })));
      return strony.flatMap(r => r.results).map(x => bezOpisu(x, typ)).filter(x => !naAntenie(x));
    });
  })));
  return czesci.flat();
}

// Szuka po tytule polskim, oryginalnym lub angielskim. Najpierw dokładny rok, potem różnica do dwóch lat.
const doPorownania = t => (t ?? '').toLocaleLowerCase('pl').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export async function znajdzTytul(query, kiedy = null, typ = null, include_adult = false) {
  const cel = doPorownania(query);
  for (const r of kiedy ? [kiedy, null] : [null]) for (const language of [JEZYK, 'en-US']) {
    const wyniki = await Promise.all((typ ? [typ] : ['tv', 'movie']).map(async t => {
      const { results } = await api(`/search/${t}`, { query, language, include_adult, [t === 'tv' ? 'first_air_date_year' : 'primary_release_year']: r });
      return results.filter(x => [x.name, x.original_name, x.title, x.original_title].some(n => n && doPorownania(n) === cel)).map(x => skrot(x, t));
    }));
    const [naj] = wyniki.flat().filter(x => !kiedy || (x.year && Math.abs(x.year - kiedy) <= 2)).sort((a, b) => b.votes - a.votes);
    if (naj) return naj;
  }
  return null;
}

// Seriale z ręcznie ułożonej listy [tytuł oryginalny, rok]. Pomija te, których TMDB nie zna.
export const poTytulach = (nazwa, tytuly) => zapamietane(`tytuly:${nazwa}:${tytuly.length}`, 30, async () => {
  const items = [];
  for (let i = 0; i < tytuly.length; i += 8) items.push(...await Promise.all(tytuly.slice(i, i + 8).map(([t, r]) => znajdzTytul(t, r, 'tv'))));
  return items.filter(Boolean).map(x => ({ ...x, overview: '' }));
});

export async function zapowiedzi() {
  const od = dzis(new Date(Date.now() + DOBA)), doD = dzis(new Date(Date.now() + 200 * DOBA));
  const [f, s] = await Promise.all([
    api('/discover/movie', {
      region: KRAJ, 'release_date.gte': od, 'release_date.lte': doD, with_release_type: '2|3', sort_by: 'popularity.desc',
    }),
    api('/discover/tv', { 'first_air_date.gte': od, 'first_air_date.lte': doD, sort_by: 'popularity.desc' }),
  ]);
  return { filmy: f.results.map(x => skrot(x, 'movie')), seriale: s.results.map(x => skrot(x, 'tv')) };
}

export async function popularne() {
  const [s, f] = await Promise.all([api('/trending/tv/week'), api('/trending/movie/week')]);
  return { seriale: s.results.map(x => skrot(x, 'tv')), filmy: f.results.map(x => skrot(x, 'movie')) };
}

const opisy = new Map();
export async function opisyOdcinkow(id, sezon) {
  const k = `${id}/${sezon}`;
  if (!opisy.has(k)) {
    const wez = async language => Object.fromEntries(
      (await api(`/tv/${id}/season/${sezon}`, { language })).episodes.map(e => [e.episode_number, e.overview]));
    const pl = await wez(JEZYK);
    if (Object.values(pl).some(o => !o)) {
      const en = await wez('en-US');
      for (const n in pl) pl[n] ||= en[n];
    }
    opisy.set(k, pl);
  }
  return opisy.get(k);
}

// Seriale mają tagi w results, filmy w keywords. Ten sam tag bywa w bazie pod dwoma numerami, łączymy je znakiem | („lub”).
function polaczTagi(k) {
  const tagi = new Map();
  for (const x of k?.results ?? k?.keywords ?? []) tagi.set(x.name, [...(tagi.get(x.name) ?? []), x.id]);
  return [...tagi].map(([nazwa, numery]) => ({ nazwa, id: numery.join('|') }));
}

// Dodatki po dotknięciu „Więcej”. Angielski opis bywa dłuższy od polskiego, a tagi TMDB ma tylko po angielsku.
const dodatki = new Map();
export async function wiecejOTytule(typ, id) {
  const k = `${typ}:${id}`;
  if (!dodatki.has(k)) {
    const d = await api(`/${typ}/${id}`, { language: 'en-US', append_to_response: 'keywords,external_ids' });
    dodatki.set(k, { opis: d.overview ?? '', imdb: d.external_ids?.imdb_id || null, tagi: polaczTagi(d.keywords) });
  }
  return dodatki.get(k);
}

// Tagi tytułu z biblioteki do poleceń. Prawie się nie zmieniają, więc trzymamy je miesiąc.
export const tagiTytulu = (typ, id) => zapamietane(`tagi:${typ}:${id}`, 30, async () => polaczTagi(await api(`/${typ}/${id}/keywords`)));

// Ile seriali i filmów w TMDB ma ten tag.
export const ileZTagiem = async tag => (await zapamietane(`ile:${tag}`, 30, () => Promise.all(['tv', 'movie'].map(async typ =>
  (await api(`/discover/${typ}`, { with_keywords: tag, include_adult: false })).total_results ?? 0)))).reduce((a, b) => a + b, 0);

// Do 60 najpopularniejszych tytułów z tagiem. Bez progu ocen, bo tytuły z rzadkimi tagami mają mało głosów.
export const zTagiem = (typ, tag) => zapamietane(`tag:${typ}:${tag}`, 3, async () => {
  const strony = await Promise.all([1, 2, 3].map(page => api(`/discover/${typ}`, { with_keywords: tag, sort_by: 'popularity.desc', include_adult: false, page })));
  return strony.flatMap(r => r.results).map(x => bezOpisu(x, typ));
});

export async function znajdzPoZewnetrznymId(ids, typ) {
  for (const [pole, zrodlo] of [['imdb', 'imdb_id'], ['tvdb', 'tvdb_id']]) {
    if (!ids?.[pole]) continue;
    const r = await api(`/find/${encodeURIComponent(ids[pole])}`, { external_source: zrodlo });
    const t = (typ === 'tv' ? r.tv_results : r.movie_results)?.[0];
    if (t) return t.id;
  }
  return null;
}

// Serial lub film o podanym numerze IMDb. Pojedynczych odcinków nie szukamy.
export async function zImdb(id) {
  const r = await api(`/find/${encodeURIComponent(id)}`, { external_source: 'imdb_id' });
  return r.tv_results?.[0] ? skrot(r.tv_results[0], 'tv') : r.movie_results?.[0] ? skrot(r.movie_results[0], 'movie') : null;
}

export const sprawdzKlucz = klucz => api('/configuration', {}, klucz);
