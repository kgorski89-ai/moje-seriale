import { IMG, WERSJA } from './config.js';
import { S, kat, wpis } from './store.js';
import { sync } from './tmdb.js';
import { html, ik } from './html.js';
import {
  dzis, plusDni, kod, ile, odmien, OCENY, GATUNKI, GRUPY, odcinki, wyemitowany, obejrzany, postep, grupa,
  coDalej, premiery, bezDaty, statystyki, obejrzanyCaly, etap, OKRESY, GATUNKI_FILTRA, gatunkiTmdb, pasuje,
  DOPLATA, skrotDostepnosci, naPlatformach,
} from './logic.js';
import { SEKCJE } from './sekcje.js';

// Stan ekranu, który nie jest częścią biblioteki.
export const ui = {
  q: '', wyniki: null, blad: null, rec: null, zap: null, pop: null, ladujeOdkrywaj: false,
  recTrwa: false, ileRec: {}, panelFiltrow: false,
  naPlat: new Set(), panelPlatform: false, wszystkiePlatformy: false,
  otwarte: new Map(), opis: new Map(), wiecej: new Map(), tagi: new Map(), dawno: false, bladSzczegolow: null,
  moje: { zakladka: 'tv', grupaTv: 'wszystkie', grupaFilm: 'watched', szuk: '', plat: [] },
};

const plakat = (x, roz = 'w342') => (x.poster
  ? html`<img class="plakat" src="${IMG}${roz}${x.poster}" alt="" loading="lazy" crossorigin="anonymous">`
  : html`<span class="plakat brak"><span>${x.title}</span></span>`);

// Okładka z odznaką, jeśli film jest obejrzany albo serial obejrzany w całości.
const caly = (typ, id) => { const w = wpis(typ, id), c = typ === 'tv' && w && kat('tv', id); return typ === 'movie' ? w?.status === 'watched' : Boolean(c) && obejrzanyCaly(w, c); };
const okladka = (typ, x, roz) => (caly(typ, x.id)
  ? html`<span class="z-odznaka">${plakat(x, roz)}<span class="odznaka">${ik('ptaszek')}<b>Obejrzany</b></span></span>` : plakat(x, roz));

const gora = (tytul, { wstecz = false, prawy = null } = {}) => html`
  <header class="gora">
    ${wstecz && html`<button class="okragly" data-a="wstecz" aria-label="Wstecz">${ik('wstecz')}</button>`}
    <h1>${tytul}</h1>
    ${prawy ?? html`<a class="okragly" href="#/ustawienia" aria-label="Ustawienia">${ik('zebatka')}</a>`}
  </header>`;

const pasek = (a, b) => html`<span class="pasek" role="img" aria-label="Obejrzane ${a} z ${b}"><i style="width:${b ? Math.round((a / b) * 100) : 0}%"></i></span>`;

export function pasekSync() {
  if (!sync.trwa || sync.razem < 3) return '';
  return html`<div class="sync" role="status"><span>Pobieram informacje o tytułach: ${sync.zrobione} z ${sync.razem}</span>${pasek(sync.zrobione, sync.razem)}</div>`;
}

const pusto = (naglowek, tekst, akcje) => html`<div class="pusto"><h2>${naglowek}</h2><p>${tekst}</p>${akcje}</div>`;

const DZIEN = new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
const DATA = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
const naDate = d => new Date(`${d}T12:00:00`);
const data = d => (d ? DATA.format(naDate(d)) : 'data nieznana');
function dzienOpis(d) {
  const t = dzis();
  if (d === t) return 'Dziś';
  if (d === plusDni(t, 1)) return 'Jutro';
  if (d === plusDni(t, -1)) return 'Wczoraj';
  const o = DZIEN.format(naDate(d));
  return o[0].toUpperCase() + o.slice(1) + (d.slice(0, 4) !== t.slice(0, 4) ? ` ${d.slice(0, 4)}` : '');
}

// ───────── Co dalej ─────────

const kartaDalej = ({ w, p }) => html`
  <li class="karta">
    <a href="#/serial/${w.id}" class="karta-link">
      ${plakat(w, 'w185')}
      <span class="karta-tresc">
        <strong>${w.title}</strong>
        <span class="odc"><b>${kod(p.nast.s, p.nast.e)}</b> ${p.nast.name}</span>
        ${pasek(p.ob, p.wyem)}
        <small>${p.zostalo === 1 ? 'Ostatni dostępny odcinek' : `Do obejrzenia: ${p.zostalo}`}</small>
      </span>
    </a>
    <button class="hak" data-a="odcinek" data-id="${w.id}" data-s="${p.nast.s}" data-e="${p.nast.e}"
      aria-label="Zaznacz ${w.title} ${kod(p.nast.s, p.nast.e)} jako obejrzany">${ik('ptaszek')}</button>
  </li>`;

function wierszPremiery(x) {
  const opis = x.typ === 'movie' ? 'Premiera filmu'
    : x.eps.length > 1 ? `Sezon ${x.eps[0].s}, odcinki ${x.eps[0].e}–${x.eps.at(-1).e}`
      : `${kod(x.eps[0].s, x.eps[0].e)} ${x.eps[0].name ?? ''}`;
  const znak = x.typ === 'tv' && x.eps[0].e === 1 ? (x.eps[0].s === 1 ? 'Nowy serial' : 'Nowy sezon') : null;
  return html`<li><a class="wiersz" href="#/${x.typ === 'tv' ? 'serial' : 'film'}/${x.w.id}">
    ${okladka(x.typ, x.w, 'w92')}<span><strong>${x.w.title}</strong><small>${opis}</small></span>${znak && html`<em class="znak">${znak}</em>`}</a></li>`;
}

const wierszeWgDat = lista => {
  const dni = Map.groupBy ? Map.groupBy(lista, x => x.data) : lista.reduce((m, x) => m.set(x.data, [...(m.get(x.data) ?? []), x]), new Map());
  return [...dni].map(([d, l]) => html`<section class="dzien"><h3 class="${d === dzis() ? 'dzis' : ''}">${dzienOpis(d)}</h3><ul class="wiersze">${l.map(wierszPremiery)}</ul></section>`);
};

export function widokDalej() {
  if (!S.set.tmdbKey) return widokPowitanie();
  const pusta = !Object.keys(S.user.shows).length && !Object.keys(S.user.movies).length;
  if (pusta) {
    return html`${gora('Co dalej')}${pusto('Tu pojawią się następne odcinki', 'Wczytaj historię z Trakt albo znajdź serial, który właśnie oglądasz.',
      html`<a class="guzik" href="#/import">Import z Trakt</a><a class="guzik cichy" href="#/odkrywaj">Znajdź serial lub film</a>`)}`;
  }
  const { teraz, dawno } = coDalej(S.user, S.cat);
  const t = dzis();
  const wkrotce = premiery(S.user, S.cat, plusDni(t, 1), plusDni(t, 7));
  const obserwowane = [...Object.values(S.user.shows).map(w => ({ ...w, typ: 'tv' })), ...Object.values(S.user.movies).map(w => ({ ...w, typ: 'movie' }))]
    .filter(w => w.status === 'planned' && (kat(w.typ, w.id)?.release ?? '9999') <= t).sort((a, b) => b.addedAt - a.addedAt).slice(0, 12);
  return html`${gora('Co dalej')}<div id="sync">${pasekSync()}</div>
    ${teraz.length ? html`<ul class="karty">${teraz.map(kartaDalej)}</ul>`
      : html`<p class="cicho">Wszystko, co teraz oglądasz, masz obejrzane.</p>`}
    ${wkrotce.length > 0 && html`<h2>W najbliższym tygodniu</h2>${wierszeWgDat(wkrotce)}`}
    ${obserwowane.length > 0 && html`<h2>Obserwowane, już dostępne</h2>${rzad('obserwowane', obserwowane, { plus: false })}`}
    ${dawno.length > 0 && html`<details class="zwijane" ${ui.dawno && { __html: 'open' }} data-t="dawno"><summary>Dawno nieoglądane <b>${dawno.length}</b>${ik('wdol')}</summary><ul class="karty">${dawno.map(kartaDalej)}</ul></details>`}`;
}

function widokPowitanie() {
  return html`<div class="powitanie">
    <img src="icons/ikona-192.png" alt="" width="72" height="72">
    <h1>Moje seriale</h1>
    <p>Aplikacja bierze tytuły, odcinki i daty premier z bazy TMDB. Potrzebuje do tego Twojego darmowego klucza.</p>
    <ol class="kroki">
      <li>Załóż konto na <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org</a>.</li>
      <li>Otwórz <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">ustawienia API</a> i poproś o klucz do użytku osobistego.</li>
      <li>Skopiuj „Klucz API” i wklej go tutaj.</li>
    </ol>
    ${formularzKlucza('Zapisz klucz')}
    <p class="cicho">Masz już kopię na Dysku Google? Otwórz na telefonie link z e-maila „Moje seriale: połącz telefon”. Wczyta klucz i całą bibliotekę.</p>
  </div>`;
}

const formularzKlucza = napis => html`<form data-f="klucz" class="pole-guzik">
  <label for="klucz">Klucz API z TMDB</label>
  <input id="klucz" name="klucz" autocomplete="off" autocapitalize="off" spellcheck="false" required value="${S.set.tmdbKey ?? ''}">
  <button class="guzik">${napis}</button><p class="blad" role="alert"></p></form>`;

// ───────── Kalendarz ─────────

export function widokKalendarz() {
  const t = dzis();
  const byly = premiery(S.user, S.cat, plusDni(t, -7), plusDni(t, -1));
  const beda = premiery(S.user, S.cat, t, plusDni(t, 400));
  const bez = bezDaty(S.user, S.cat);
  if (!byly.length && !beda.length && !bez.length) {
    return html`${gora('Kalendarz')}${pusto('Brak premier w kalendarzu', 'Pojawią się tu nowe odcinki seriali, które oglądasz, i premiery obserwowanych tytułów.',
      html`<a class="guzik" href="#/odkrywaj">Zobacz zapowiedzi</a>`)}`;
  }
  return html`${gora('Kalendarz')}
    ${byly.length > 0 && html`<details class="zwijane"><summary>Ostatni tydzień <b>${byly.length}</b>${ik('wdol')}</summary>${wierszeWgDat(byly)}</details>`}
    ${beda.length ? wierszeWgDat(beda) : html`<p class="cicho">Żaden z Twoich tytułów nie ma jeszcze podanej daty premiery.</p>`}
    ${bez.length > 0 && html`<h2>Czekają na datę</h2><ul class="wiersze">${bez.map(x => html`<li><a class="wiersz" href="#/${x.typ === 'tv' ? 'serial' : 'film'}/${x.w.id}">
      ${okladka(x.typ, x.w, 'w92')}<span><strong>${x.w.title}</strong><small>${x.typ === 'tv' ? 'Kolejny sezon bez daty' : 'Film bez daty premiery'}</small></span></a></li>`)}</ul>`}`;
}

// ───────── Odkrywaj ─────────

const kafel = (x, { plus = true, ukryj = false } = {}) => {
  const w = wpis(x.typ, x.id);
  return html`<li class="kafel">
    <a href="#/${x.typ === 'tv' ? 'serial' : 'film'}/${x.id}">${okladka(x.typ, x)}<strong>${x.title}</strong>
      <small>${x.bo || x.tag ? [x.year, x.bo ? `podobne do: ${x.bo}` : `tag: ${x.tag}`].filter(Boolean).join(', ') : x.zapowiedz ? data(x.release) : [x.year, x.typ === 'movie' ? 'film' : 'serial'].filter(Boolean).join(', ')}</small></a>
    ${plus && html`<button class="rog ${w?.status ? 'jest' : ''}" data-a="obserwuj" data-typ="${x.typ}" data-id="${x.id}"
      aria-label="${w?.status ? `${x.title}: jest w bibliotece` : `Obserwuj ${x.title}`}">${ik(w?.status ? 'ptaszek' : 'plus')}</button>`}
    ${ukryj && html`<button class="ukryj" data-a="ukryj" data-typ="${x.typ}" data-id="${x.id}" aria-label="Nie polecaj: ${x.title}">Nie polecaj</button>`}
  </li>`;
};
const NA_RAZ = 30;
// data-rzad: po tym kluczu aplikacja pamięta, jak daleko rząd był przewinięty.
const rzad = (k, l, o) => {
  const n = ui.ileRec[k] ?? NA_RAZ;
  return html`<ul class="rzad" data-rzad="${k}">${l.slice(0, n).map(x => kafel(x, o))}
    ${l.length > n && html`<li class="kafel wiecej"><button data-a="wiecej" data-k="${k}" data-n="${n + NA_RAZ}">Pokaż więcej</button></li>`}</ul>`;
};

// Platformy do wyboru, wspólne dla „Odkrywaj” i „Moje”: najpierw największe i te już wybrane, reszta po „Pokaż wszystkie”.
const PLATFORMY_NA_START = 10;
const listaPlatform = () => S.cat.get('rec:platformy')?.items ?? [];
const nazwaPlatformy = id => (id === DOPLATA ? 'Za dopłatą' : listaPlatform().find(p => p.id === id)?.name ?? 'Inna platforma');
function wyborPlatform(akcja, wybrane) {
  const l = listaPlatform(), widac = l.filter((p, i) => ui.wszystkiePlatformy || i < PLATFORMY_NA_START || wybrane.includes(p.id));
  return html`${l.length ? html`
    <div class="chipy" role="group" aria-label="Platforma">${[...widac.map(p => p.id), DOPLATA].map(id =>
      html`<button data-a="${akcja}" data-k="plat" data-v="${id}" aria-pressed="${String(wybrane.includes(id))}">${nazwaPlatformy(id)}</button>`)}</div>
    ${widac.length < l.length && html`<button class="tekstowy" data-a="wszystkie-platformy">Pokaż wszystkie platformy (${l.length})</button>`}
    <small>Platformy pokazują abonament i darmowe. „Za dopłatą” to wypożyczenie lub zakup w dowolnym serwisie. Dane: JustWatch</small>`
    : html`<p class="cicho">Lista platform pojawi się po połączeniu z internetem.</p>`}`;
}

export const filtry = () => ({ gat: [], lata: [], plat: [], ...S.set.filtry });

function panelFiltrow() {
  const f = filtry();
  const nazwy = [...f.plat.map(nazwaPlatformy), ...f.gat.map(g => GATUNKI[g]), ...OKRESY.filter(o => f.lata.includes(o.k)).map(o => o.nazwa)];
  const grupa = (k, tytul, l) => html`<p id="f-${k}">${tytul}</p><div class="chipy" role="group" aria-labelledby="f-${k}">${l.map(([v, n]) =>
    html`<button data-a="filtr" data-k="${k}" data-v="${v}" aria-pressed="${String(f[k].includes(v))}">${n}</button>`)}</div>`;
  return html`<details class="zwijane filtry" ${ui.panelFiltrow && { __html: 'open' }} data-t="panelFiltrow">
    <summary>Filtry <b>${nazwy.join(', ') || 'platforma, gatunek i lata'}</b>${ik('wdol')}</summary>
    <p>Platforma</p>${wyborPlatform('filtr', f.plat)}
    ${grupa('lata', 'Lata produkcji', OKRESY.map(o => [o.k, o.nazwa]))}
    ${grupa('gat', 'Gatunek', GATUNKI_FILTRA.map(g => [g, GATUNKI[g]]))}
    <div class="akcje"><button class="guzik cichy" data-a="zamknij-filtry">Gotowe</button>
      ${nazwy.length > 0 && html`<button class="tekstowy" data-a="wyczysc-filtry">Wyczyść filtry</button>`}</div>
  </details>`;
}

export function wynikiSzukania() {
  if (ui.blad) return html`<p class="blad" role="alert">${ui.blad}</p>`;
  if (ui.wyniki === null) return html`<p class="cicho">Szukam…</p>`;
  if (!ui.wyniki.length) return html`<p class="cicho">Nic nie znalazłem dla „${ui.q}”. Spróbuj oryginalnego tytułu.</p>`;
  return html`<ul class="wiersze">${ui.wyniki.map(x => {
    const w = wpis(x.typ, x.id);
    return html`<li class="z-guzikiem"><a class="wiersz" href="#/${x.typ === 'tv' ? 'serial' : 'film'}/${x.id}">${okladka(x.typ, x, 'w92')}
      <span><strong>${x.title}</strong><small>${[x.typ === 'tv' ? 'Serial' : 'Film', x.year].filter(Boolean).join(', ')}${w?.status ? ` · ${caly(x.typ, x.id) ? 'obejrzany' : 'w bibliotece'}` : ''}</small></span></a>
      <button class="okragly ${w?.status ? 'jest' : ''}" data-a="obserwuj" data-typ="${x.typ}" data-id="${x.id}" aria-label="${w?.status ? 'Jest w bibliotece' : `Obserwuj ${x.title}`}">${ik(w?.status ? 'ptaszek' : 'plus')}</button></li>`;
  })}</ul>`;
}

export function trescOdkrywaj() {
  if (ui.q.trim().length > 1) return wynikiSzukania();
  const cz = [], f = filtry(), filtruje = f.gat.length + f.lata.length + f.plat.length > 0;
  const sekcja = (k, tyt, l, o, pusta) => {
    const widoczne = (l ?? []).filter(x => pasuje(x, f) && (!f.plat.length || ui.naPlat.has(`${x.typ}:${x.id}`)) && !S.user.hidden[`${x.typ}:${x.id}`]);
    if (widoczne.length) cz.push(html`<h2>${tyt}</h2>${rzad(k, widoczne, o)}`);
    else if (pusta && filtruje) cz.push(html`<h2>${tyt}</h2><p class="cicho">${pusta}</p>`);
  };
  const brak = ui.recTrwa ? 'Szukam propozycji…' : ui.blad ?? 'Nic nie pasuje do tych filtrów.';
  const brakTv = f.gat.length && !gatunkiTmdb('tv', f.gat).length ? `W bazie TMDB seriale nie mają gatunku: ${f.gat.map(g => GATUNKI[g]).join(', ')}.` : brak;
  const brakFilmow = f.gat.length && !gatunkiTmdb('movie', f.gat).length ? `W bazie TMDB filmy nie mają gatunku: ${f.gat.map(g => GATUNKI[g]).join(', ')}.` : brak;
  sekcja('tv', 'Seriale dla Ciebie', ui.rec?.tv, { ukryj: true }, brakTv);
  sekcja('movie', 'Filmy dla Ciebie', ui.rec?.movie, { ukryj: true }, brakFilmow);
  for (const s of SEKCJE) sekcja(s.k, s.nazwa, ui.rec?.[s.k], { ukryj: true }, brakTv);
  sekcja('zap-film', 'Nadchodzące filmy', ui.zap?.filmy.map(x => ({ ...x, zapowiedz: true })));
  sekcja('zap-tv', 'Nadchodzące seriale', ui.zap?.seriale.map(x => ({ ...x, zapowiedz: true })));
  sekcja('pop-tv', 'Popularne seriale', ui.pop?.seriale);
  sekcja('pop-film', 'Popularne filmy', ui.pop?.filmy);
  if (!filtruje && ui.rec && !ui.recTrwa && !ui.rec.tv.length && !ui.rec.movie.length) cz.unshift(html`<p class="cicho">${ui.blad ?? 'Polecenia pojawią się, gdy zaznaczysz kilka obejrzanych tytułów.'}</p>`);
  if (!cz.length) cz.push(html`<p class="cicho">${ui.blad ?? 'Wczytuję propozycje…'}</p>`);
  return [panelFiltrow(), ...cz];
}

export const widokOdkrywaj = () => html`${gora('Odkrywaj')}
  <form class="szukaj" role="search" data-f="szukaj">${ik('lupa')}<input id="q" type="search" placeholder="Tytuł serialu lub filmu" aria-label="Szukaj serialu lub filmu" autocomplete="off" enterkeyhint="search" value="${ui.q}"></form>
  <div id="odkrywaj">${trescOdkrywaj()}</div>`;

// ───────── Moje ─────────

const zakladki = akt => html`<nav class="zakladki" aria-label="Biblioteka">${[['tv', 'Seriale'], ['movie', 'Filmy'], ['listy', 'Listy'], ['staty', 'Statystyki']]
  .map(([k, n]) => html`<button data-a="zakladka" data-k="${k}" aria-pressed="${String(akt === k)}">${n}</button>`)}</nav>`;

const naMoich = (typ, w) => naPlatformach(skrotDostepnosci(kat(typ, w.id)?.prov), ui.moje.plat);

export function panelPlatform() {
  const { plat } = ui.moje;
  return html`<details class="zwijane filtry" ${ui.panelPlatform && { __html: 'open' }} data-t="panelPlatform">
    <summary>Platformy <b>${plat.map(nazwaPlatformy).join(', ') || 'wszystkie'}</b>${ik('wdol')}</summary>
    ${wyborPlatform('platforma', plat)}
    ${plat.length > 0 && html`<div class="akcje"><button class="tekstowy" data-a="wyczysc-platformy">Wyczyść platformy</button></div>`}
  </details>`;
}

export function listaMoje() {
  const { zakladka: z, szuk } = ui.moje;
  const g = z === 'tv' ? ui.moje.grupaTv : ui.moje.grupaFilm;
  const t = dzis();
  const lista = Object.values(z === 'tv' ? S.user.shows : S.user.movies)
    .filter(w => naMoich(z, w))
    .filter(w => w.title.toLocaleLowerCase('pl').includes(szuk.trim().toLocaleLowerCase('pl')))
    .filter(w => (z === 'tv' ? (g === 'wszystkie' ? w.status : grupa(w, kat('tv', w.id), t) === g) : (w.status ?? 'bez') === g))
    .sort((a, b) => a.title.localeCompare(b.title, 'pl'));
  if (!lista.length) return html`<p class="cicho">${szuk ? 'Brak takiego tytułu w tej grupie.' : ui.moje.plat.length ? 'W tej grupie nic nie jest teraz dostępne na wybranych platformach.' : 'Ta grupa jest pusta.'}</p>`;
  return html`<ul class="siatka">${lista.map(w => {
    const c = z === 'tv' && kat('tv', w.id);
    const p = c && postep(w, c, t);
    return html`<li class="kafel"><a href="#/${z === 'tv' ? 'serial' : 'film'}/${w.id}">${okladka(z, w, 'w185')}
      ${p && p.ob > 0 && p.ob < p.wyem && pasek(p.ob, p.wyem)}<strong>${w.title}</strong>
      <small>${w.rating ? OCENY[w.rating - 1].krotko : p && p.ob ? `${p.ob} z ${p.wyem}` : w.year}</small></a></li>`;
  })}</ul>`;
}

function grupyMoje() {
  const z = ui.moje.zakladka, t = dzis(), n = {};
  const wsz = Object.values(z === 'tv' ? S.user.shows : S.user.movies).filter(w => naMoich(z, w));
  for (const w of wsz) { const g = z === 'tv' ? grupa(w, kat('tv', w.id), t) : w.status ?? 'bez'; n[g] = (n[g] ?? 0) + 1; }
  const nazwy = z === 'tv' ? { wszystkie: 'Wszystkie', ...GRUPY } : { watched: 'Obejrzane', planned: 'Obserwowane', bez: 'Tylko na listach' };
  n.wszystkie = wsz.filter(w => w.status).length;
  const akt = z === 'tv' ? ui.moje.grupaTv : ui.moje.grupaFilm;
  return html`<div class="chipy" role="group" aria-label="Filtr">${Object.entries(nazwy).filter(([k]) => n[k] || k === akt).map(([k, v]) =>
    html`<button data-a="grupa" data-k="${k}" aria-pressed="${String(k === akt)}">${v} <b>${n[k] ?? 0}</b></button>`)}</div>`;
}

function widokListy() {
  return html`<ul class="wiersze listy">${S.user.lists.map(l => html`<li><a class="wiersz" href="#/lista/${l.id}">
      <span class="stos">${l.items.slice(0, 3).map(k => { const [typ, id] = k.split(':'); return plakat(wpis(typ, id) ?? { title: '' }, 'w92'); })}</span>
      <span><strong>${l.name}</strong><small>${ile(l.items.length, 'tytuł', 'tytuły', 'tytułów')}</small></span></a></li>`)}</ul>
    ${!S.user.lists.length && html`<p class="cicho">Listy porządkują tytuły po swojemu, np. „Na święta” albo „Z dziećmi”.</p>`}
    <form data-f="nowa-lista" class="pole-guzik"><label for="nl">Nowa lista</label><input id="nl" name="nazwa" maxlength="60" required placeholder="Nazwa listy"><button class="guzik">Utwórz</button></form>
    <a class="tekstowy" href="#/imdb">Wklej tytuły lub wczytaj plik z IMDb</a>`;
}

function widokStaty() {
  const r = statystyki(S.user, S.cat);
  if (!r.odcinki && !r.filmy) return html`<p class="cicho">Statystyki pojawią się po zaznaczeniu pierwszych tytułów.</p>`;
  const godz = min => Math.round(min / 60);
  const g = godz(r.minSerial + r.minFilm);
  const slupki = (l, opis) => { const m = Math.max(...l.map(x => x.v), 1); return html`<ul class="slupki">${l.map(x => html`<li><span>${x.n}</span><i style="width:${(x.v / m) * 100}%"></i><b>${opis(x.v)}</b></li>`)}</ul>`; };
  const gat = Object.entries(r.gatunki).map(([k, v]) => ({ n: GATUNKI[k] ?? 'Inne', v })).sort((a, b) => b.v - a.v).slice(0, 8);
  const oceny = OCENY.map(o => ({ n: o.nazwa, v: r.oceny[o.v] })).reverse();
  return html`<p class="wielka"><b>${g.toLocaleString('pl-PL')}</b> ${odmien(g, 'godzina', 'godziny', 'godzin')} przed ekranem<small>to około ${ile(Math.max(1, Math.round(g / 24)), 'doba', 'doby', 'dób')} bez przerwy</small></p>
    <dl class="liczby">
      <div><dt>Odcinki</dt><dd>${r.odcinki.toLocaleString('pl-PL')}</dd></div><div><dt>Seriale</dt><dd>${r.seriale}</dd></div>
      <div><dt>W tym ukończone</dt><dd>${r.ukonczone}</dd></div><div><dt>Filmy</dt><dd>${r.filmy.toLocaleString('pl-PL')}</dd></div>
    </dl>
    ${r.najdluzej.length > 0 && html`<h2>Najwięcej czasu</h2>${slupki(r.najdluzej.slice(0, 8).map(x => ({ n: x.title, v: x.min })), v => `${Math.max(1, godz(v))} godz.`)}`}
    ${gat.length > 0 && html`<h2>Najczęściej oglądane gatunki</h2>${slupki(gat, v => ile(v, 'tytuł', 'tytuły', 'tytułów'))}`}
    ${oceny.some(o => o.v) && html`<h2>Twoje oceny</h2>${slupki(oceny, v => v)}`}`;
}

export function widokMoje() {
  const z = ui.moje.zakladka;
  return html`${gora('Moje')}${zakladki(z)}${z === 'listy' ? widokListy() : z === 'staty' ? widokStaty() : html`
    <form class="szukaj" role="search" data-f="nic">${ik('lupa')}<input id="szuk-moje" type="search" placeholder="Szukaj w bibliotece" aria-label="Szukaj w bibliotece" autocomplete="off" value="${ui.moje.szuk}"></form>
    <div id="platformy-moje">${panelPlatform()}</div>${grupyMoje()}<div id="lista-moje">${listaMoje()}</div>`}`;
}

export function widokLista(id) {
  const l = S.user.lists.find(x => x.id === id);
  if (!l) return html`${gora('Lista', { wstecz: true })}<p class="cicho">Tej listy już nie ma.</p>`;
  const ukr = S.set.ukryjNaListach ?? {};
  const tytuly = l.items.map(k => { const [typ, i] = k.split(':'), w = wpis(typ, i); return w && { typ, w, etap: etap(typ, w) }; }).filter(Boolean);
  const widoczne = tytuly.filter(x => !ukr[x.etap]);
  const ileEtap = k => tytuly.filter(x => x.etap === k).length;
  const chipy = [['zaczete', 'Ukryj obejrzane i zaczęte'], ['pozniej', 'Ukryj obserwowane']].filter(([k]) => ileEtap(k));
  return html`${gora(l.name, { wstecz: true, prawy: html`<button class="okragly" data-a="usun-liste" data-id="${l.id}" aria-label="Usuń listę">${ik('kosz')}</button>` })}
    ${chipy.length > 0 && html`<div class="chipy zawijane" role="group" aria-label="Ukrywanie tytułów">${chipy.map(([k, n]) =>
      html`<button data-a="ukryj-na-listach" data-k="${k}" aria-pressed="${String(Boolean(ukr[k]))}">${n} <b>${ileEtap(k)}</b></button>`)}</div>`}
    ${widoczne.length > 0 && html`<ul class="siatka">${widoczne.map(x => html`<li class="kafel"><a href="#/${x.typ === 'tv' ? 'serial' : 'film'}/${x.w.id}">${okladka(x.typ, x.w, 'w185')}<strong>${x.w.title}</strong><small>${x.w.year}</small></a></li>`)}</ul>`}
    ${!widoczne.length && html`<p class="cicho">${tytuly.length ? 'Wszystkie tytuły z tej listy są teraz ukryte.' : 'Lista jest pusta. Otwórz serial lub film i wybierz „Listy”.'}</p>`}`;
}

// ───────── Strona tytułu ─────────

const STATUSY = [['planned', 'Obserwuję'], ['watching', 'Oglądam'], ['paused', 'Wstrzymane'], ['dropped', 'Porzucone']];

const ocenianie = (typ, id, w) => html`<fieldset class="oceny"><legend>Moja ocena</legend>${OCENY.map(o =>
  html`<button data-a="ocena" data-typ="${typ}" data-id="${id}" data-v="${o.v}" aria-pressed="${String(w?.rating === o.v)}">${o.nazwa}</button>`)}</fieldset>`;

function gdzieObejrzec(c) {
  const p = c.prov;
  const l = (nazwa, x) => x?.length > 0 && html`<div class="serwisy"><span>${nazwa}</span>${[...new Map(x.map(s => [s.id, s])).values()].slice(0, 8).map(s =>
    html`<img src="${IMG}w92${s.logo}" alt="${s.name}" title="${s.name}" loading="lazy" crossorigin="anonymous">`)}</div>`;
  return html`<section><h2>Gdzie obejrzeć w Polsce</h2>${p && (p.abo.length || p.wyp.length || p.kup.length)
    ? html`${l('W abonamencie', p.abo)}${l('Wypożyczenie', p.wyp)}${l('Zakup', p.kup)}<small class="zrodlo">Dane: JustWatch</small>`
    : html`<p class="cicho">Brak informacji o dostępności w Polsce.</p>`}</section>`;
}

const naglowekTytulu = (typ, c, meta) => html`<div class="okladka">${c.backdrop && html`<img class="tlo" src="${IMG}w780${c.backdrop}" alt="" crossorigin="anonymous">`}
  <button class="okragly" data-a="wstecz" aria-label="Wstecz">${ik('wstecz')}</button></div>
  <div class="tytulowy">${okladka(typ, c)}<div><h1>${c.title}</h1>${c.origTitle && c.origTitle !== c.title && html`<p class="oryg">${c.origTitle}</p>`}<p class="meta">${meta.filter(Boolean).join(' · ')}</p>
  <p class="meta">${c.genres.map(g => GATUNKI[g]).filter(Boolean).slice(0, 3).join(', ')}</p></div></div>`;

// Opis, a po dotknięciu „Więcej”: dłuższy opis, tagi i strony tytułu w innych serwisach.
function opisTytulu(typ, id, c) {
  const d = ui.wiecej.get(`${typ}:${id}`);
  const strona = (adres, nazwa) => html`<a class="guzik cichy" href="${adres}" target="_blank" rel="noopener">${nazwa}</a>`;
  return html`${c.overview && html`<p class="opis">${c.overview}</p>`}
    <button class="tekstowy" data-a="wiecej-o-tytule" data-typ="${typ}" data-id="${id}" aria-expanded="${String(Boolean(d))}">${d ? 'Mniej' : 'Więcej'}</button>
    ${d && html`<div class="wiecej">
      ${d.trwa && html`<p class="cicho">Wczytuję…</p>`}${d.blad && html`<p class="cicho">${d.blad}</p>`}
      ${d.opis?.length > (c.overview ?? '').length && html`<h3>Dłuższy opis po angielsku</h3><p lang="en">${d.opis}</p>`}
      ${d.tagi?.length > 0 && html`<h3>Tagi</h3><ul class="tagi" lang="en">${d.tagi.map(t =>
        html`<li><a href="#/tag/${typ}/${id}/${t.id}/${encodeURIComponent(t.nazwa)}">${t.nazwa}</a></li>`)}</ul>`}
      <div class="akcje">${strona(`https://www.themoviedb.org/${typ}/${id}?language=pl-PL`, 'Strona w TMDB')}${d.imdb && strona(`https://www.imdb.com/title/${d.imdb}/`, 'Strona w IMDb')}
        ${strona(`https://www.filmweb.pl/search#/?query=${encodeURIComponent(c.title)}`, 'Szukaj w Filmwebie')}</div></div>`}`;
}

const stopkaTytulu = (typ, id, w) => html`<section><h2>Moje</h2>${ocenianie(typ, id, w)}
  <label class="notatka">Notatka<textarea data-n="${typ}:${id}" rows="2" placeholder="Np. kto polecił">${w?.note ?? ''}</textarea></label></section>
  ${w && html`<button class="tekstowy grozny" data-a="usun" data-typ="${typ}" data-id="${id}">Usuń z biblioteki</button>`}`;

const guzikListy = (typ, id) => {
  const n = S.user.lists.filter(l => l.items.includes(`${typ}:${id}`)).length;
  return html`<button class="guzik cichy" data-a="listy" data-typ="${typ}" data-id="${id}">${ik('lista')}Listy${n > 0 && ` (${n})`}</button>`;
};

const ladowanie = () => (ui.bladSzczegolow
  ? html`${gora('', { wstecz: true })}${pusto('Nie udało się wczytać', ui.bladSzczegolow, html`<button class="guzik" data-a="ponow">Spróbuj ponownie</button>`)}`
  : html`${gora('', { wstecz: true })}<p class="cicho">Wczytuję…</p>`);

export function widokSerial(id) {
  const c = kat('tv', id), w = wpis('tv', id), t = dzis();
  if (!c) return ladowanie();
  const p = postep(w ?? { seen: {} }, c, t);
  const glowne = !w?.status
    ? html`<button class="guzik" data-a="status" data-id="${id}" data-v="planned">${ik('plus')}Obserwuj</button>`
    : p.nast ? html`<button class="guzik" data-a="odcinek" data-id="${id}" data-s="${p.nast.s}" data-e="${p.nast.e}">${ik('ptaszek')}Zaznacz ${kod(p.nast.s, p.nast.e)}</button>`
      : null;
  return html`${naglowekTytulu('tv', c, [c.year, c.network, c.canceled ? 'anulowany' : c.ended ? 'zakończony' : null])}
    <div class="akcje">${glowne}${guzikListy('tv', id)}</div>
    ${w?.status && html`<div class="chipy" role="group" aria-label="Status">${STATUSY.map(([k, n]) => html`<button data-a="status" data-id="${id}" data-v="${k}" aria-pressed="${String(w.status === k)}">${n}</button>`)}</div>`}
    <div class="stan">${pasek(p.ob, p.wyem)}<p>${p.ob} z ${ile(p.wyem, 'odcinka', 'odcinków', 'odcinków')}${p.zapow ? html`<br>Następny odcinek: <b>${kod(p.zapow.s, p.zapow.e)}, ${dzienOpis(p.zapow.air).toLocaleLowerCase('pl')}</b>` : !c.ended && !p.nast ? html`<br>Data kolejnego odcinka nie jest jeszcze znana.` : ''}</p></div>
    ${p.luki.length > 0 && html`<p class="luki">Wcześniej ${odmien(p.luki.length, 'został', 'zostały', 'zostało')} ${ile(p.luki.length, 'nieoznaczony odcinek', 'nieoznaczone odcinki', 'nieoznaczonych odcinków')}. <button class="tekstowy" data-a="luki" data-id="${id}">Zaznacz je</button></p>`}
    ${opisTytulu('tv', id, c)}
    <section><div class="naglowek-z-akcja"><h2>Sezony</h2>${p.wyem > 0 && html`<button class="tekstowy" data-a="caly" data-id="${id}">${p.ob >= p.wyem ? 'Odznacz cały serial' : 'Zaznacz cały serial'}</button>`}</div>
      ${[...c.seasons.filter(s => s.n > 0), ...c.seasons.filter(s => s.n === 0)].map(s => sezon(id, c, w, s, t))}</section>
    ${gdzieObejrzec(c)}${stopkaTytulu('tv', id, w)}`;
}

function sezon(id, c, w, s, t) {
  const wyem = s.eps.filter(e => wyemitowany(e, c, t) || obejrzany(w, s.n, e.n));
  const ob = s.eps.filter(e => obejrzany(w, s.n, e.n)).length;
  const otw = ui.otwarte.get(id)?.has(s.n);
  const komplet = wyem.length > 0 && ob >= wyem.length;
  const nazwa = s.n === 0 ? 'Odcinki specjalne' : `Sezon ${s.n}`;
  return html`<div class="sezon"><div class="sezon-gora">
      <button class="rozwin" data-a="rozwin" data-id="${id}" data-s="${s.n}" aria-expanded="${String(Boolean(otw))}">${ik('wdol')}<strong>${nazwa}</strong><small>${ob} z ${wyem.length || s.eps.length}</small></button>
      <button class="hak maly ${komplet ? 'jest' : ''}" data-a="sezon" data-id="${id}" data-s="${s.n}" ${!wyem.length && { __html: 'disabled' }} aria-pressed="${String(komplet)}" aria-label="${komplet ? 'Odznacz' : 'Zaznacz'} ${nazwa.toLowerCase()}">${ik('ptaszek')}</button></div>
    ${otw && html`<ul class="odcinki">${s.eps.map(e => {
      const jest = obejrzany(w, s.n, e.n), mozna = wyemitowany(e, c, t) || jest, kl = `${id}/${s.n}/${e.n}`, op = ui.opis.get(kl);
      return html`<li class="${mozna ? '' : 'przyszly'}"><button class="odc-tresc" data-a="opis" data-id="${id}" data-s="${s.n}" data-e="${e.n}" aria-expanded="${String(op !== undefined)}">
        <span><b>${e.n}.</b> ${e.name}</span><small>${e.air ? data(e.air) : 'data nieznana'}${e.rt ? ` · ${e.rt} min` : ''}</small>${op !== undefined && html`<span class="odc-opis">${op}</span>`}</button>
        <button class="hak maly ${jest ? 'jest' : ''}" data-a="odcinek" data-id="${id}" data-s="${s.n}" data-e="${e.n}" ${!mozna && { __html: 'disabled' }} aria-pressed="${String(jest)}" aria-label="${kod(s.n, e.n)} obejrzany">${ik('ptaszek')}</button></li>`;
    })}</ul>`}</div>`;
}

export function widokFilm(id) {
  const c = kat('movie', id), w = wpis('movie', id);
  if (!c) return ladowanie();
  const ob = w?.status === 'watched', plan = w?.status === 'planned';
  return html`${naglowekTytulu('movie', c, [c.year, c.runtime && `${c.runtime} min`])}
    <div class="akcje">
      <button class="guzik ${ob ? 'jest' : ''}" data-a="film" data-id="${id}" aria-pressed="${String(ob)}">${ik('ptaszek')}${ob ? 'Obejrzany' : 'Zaznacz jako obejrzany'}</button>
      ${!ob && html`<button class="guzik cichy" data-a="obserwuj" data-typ="movie" data-id="${id}" aria-pressed="${String(plan)}">${ik(plan ? 'ptaszek' : 'plus')}${plan ? 'Obserwujesz' : 'Obserwuj'}</button>`}
      ${guzikListy('movie', id)}</div>
    ${ob && html`<p class="luki">${(w.plays || 1) > 1 ? `Obejrzany ${w.plays} razy. ` : ''}<button class="tekstowy" data-a="powtorka" data-id="${id}">${ik('powtorz')}Dodaj kolejny seans</button></p>`}
    <p class="meta premiera">${c.releasePL ? 'Premiera w Polsce' : 'Premiera'}: ${data(c.release)}${c.online && c.online !== c.release ? ` · online: ${data(c.online)}` : ''}</p>
    ${opisTytulu('movie', id, c)}
    ${gdzieObejrzec(c)}${stopkaTytulu('movie', id, w)}`;
}

// Inne tytuły z tym samym tagiem. Bez tytułu, z którego przyszliśmy, i bez „Nie polecaj”.
export function widokTag(typ, id, tag, nazwa = '') {
  const k = `${typ}/${id}/${tag}`, t = ui.tagi.get(k), glowa = gora(decodeURIComponent(nazwa), { wstecz: true });
  if (t?.blad) return html`${glowa}${pusto('Nie udało się wczytać', t.blad, html`<button class="guzik" data-a="ponow">Spróbuj ponownie</button>`)}`;
  if (!t?.tv) return html`${glowa}<p class="cicho">Wczytuję…</p>`;
  const lista = t[t.typ].filter(x => !(x.typ === typ && x.id === Number(id)) && !S.user.hidden[`${x.typ}:${x.id}`]);
  return html`${glowa}<div class="zakladki" role="group" aria-label="Rodzaj">${[['tv', 'Seriale'], ['movie', 'Filmy']].map(([v, n]) =>
    html`<button data-a="zakladka-tagu" data-k="${k}" data-v="${v}" aria-pressed="${String(t.typ === v)}">${n}</button>`)}</div>
    ${lista.length ? html`<ul class="siatka">${lista.map(x => kafel(x))}</ul>`
      : html`<p class="cicho">Nie ma innych ${t.typ === 'tv' ? 'seriali' : 'filmów'} z tym tagiem.</p>`}`;
}

// ───────── Ustawienia i import ─────────

export function widokUstawienia() {
  const u = S.set;
  return html`${gora('Ustawienia', { wstecz: true, prawy: html`` })}
    <section><h2>Kopia na Dysku Google</h2>
      ${u.kopiaUrl ? html`
        <p>${u.kopiaBlad ? html`<span class="blad">Ostatnia próba nie powiodła się: ${u.kopiaBlad}</span>` : u.kopiaKiedy ? `Ostatnia kopia: ${new Date(u.kopiaKiedy).toLocaleString('pl-PL', { dateStyle: 'long', timeStyle: 'short' })}` : 'Połączono. Pierwsza kopia powstanie po pierwszej zmianie.'}</p>
        <div class="akcje"><button class="guzik" data-a="kopia-teraz">Zrób kopię teraz</button><button class="guzik cichy" data-a="przywroc">Przywróć z kopii</button></div>
        <label class="przelacznik"><input type="checkbox" data-z="email" ${u.email !== false && { __html: 'checked' }}> E-mail w dniu premiery nowego odcinka lub filmu</label>
        <button class="tekstowy grozny" data-a="rozlacz">Odłącz Dysk Google</button>`
      : html`<p>Kopia zapisuje się raz dziennie. Jednorazowe przygotowanie skryptu opisuje plik INSTRUKCJA. Potem otwórz link z e-maila albo wpisz dane ręcznie:</p>
        <form data-f="polacz" class="pole-guzik pion"><label for="ku">Adres skryptu</label><input id="ku" name="url" type="url" required placeholder="https://script.google.com/macros/s/…/exec">
        <label for="kk">Klucz połączenia</label><input id="kk" name="klucz" required autocomplete="off" autocapitalize="off" spellcheck="false"><button class="guzik">Połącz</button><p class="blad" role="alert"></p></form>`}
    </section>
    <section><h2>Import z Trakt</h2><p>Możesz go powtarzać. Nic się nie zdubluje, dojdą tylko nowe tytuły.</p><a class="guzik cichy" href="#/import">Wczytaj plik z Trakt</a></section>
    <section><h2>Wczytaj listę</h2><p>Wklejone tytuły albo plik z IMDb trafią na listę w zakładce Moje.</p><a class="guzik cichy" href="#/imdb">Wczytaj listę</a></section>
    <section><h2>Plik na telefonie</h2><p>Kopia bez Dysku Google, do zapisania w dowolnym miejscu.</p>
      <div class="akcje"><button class="guzik cichy" data-a="eksport">Zapisz plik</button><label class="guzik cichy">Wczytaj plik<input type="file" data-p="kopia" accept=".json,application/json" hidden></label></div></section>
    <section><h2>Klucz TMDB</h2>${formularzKlucza('Zmień')}</section>
    <section class="o-aplikacji"><h2>O aplikacji</h2>
      <p><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" height="14"></p>
      <p>This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.</p>
      <p>Informacje o tytułach i plakaty: TMDB. Dostępność w serwisach: JustWatch. Wersja ${WERSJA}.</p></section>`;
}

export function widokImport() {
  const i = ui.import;
  return html`${gora('Import z Trakt', { wstecz: true, prawy: html`` })}
    ${!i?.wynik && html`<ol class="kroki"><li>W przeglądarce otwórz <a href="https://trakt.tv/settings/data" target="_blank" rel="noopener">ustawienia danych na trakt.tv</a>.</li>
      <li>W części „Raw Export” wybierz „Export now” i poczekaj na e-mail z linkiem.</li><li>Pobierz plik ZIP i wskaż go tutaj, bez rozpakowywania.</li></ol>
      <label class="guzik ${i?.trwa ? 'zajety' : ''}">${i?.trwa ? 'Wczytuję…' : 'Wybierz plik ZIP'}<input type="file" data-p="trakt" accept=".zip,.json,application/zip,application/json" multiple hidden ${i?.trwa && { __html: 'disabled' }}></label>`}
    ${i?.blad && html`<p class="blad" role="alert">${i.blad}</p>`}
    ${i?.wynik && html`<div class="wynik"><h2>Wczytano</h2><dl class="liczby">
        <div><dt>Seriale</dt><dd>${i.wynik.seriale}</dd></div><div><dt>Odcinki</dt><dd>${i.wynik.odcinki.toLocaleString('pl-PL')}</dd></div>
        <div><dt>Filmy</dt><dd>${i.wynik.filmy}</dd></div><div><dt>Obserwowane</dt><dd>${i.wynik.obserwowane}</dd></div>
        <div><dt>Oceny</dt><dd>${i.wynik.oceny}</dd></div><div><dt>Listy</dt><dd>${i.wynik.listy}</dd></div></dl>
      <div id="sync">${pasekSync()}</div>
      ${i.wynik.pominiete.length > 0 && html`<details class="zwijane"><summary>Nie znalazłem w TMDB <b>${i.wynik.pominiete.length}</b>${ik('wdol')}</summary><ul class="proste">${i.wynik.pominiete.map(n => html`<li>${n}</li>`)}</ul><p class="cicho">Możesz je wyszukać i zaznaczyć ręcznie.</p></details>`}
      <a class="guzik" href="#/">Gotowe</a></div>`}`;
}

export function widokImdb() {
  const i = ui.imdb, w = i?.wynik, stop = i?.trwa && { __html: 'disabled' }, wybrana = S.user.lists.find(l => l.id === i?.lista);
  return html`${gora('Wczytaj listę', { wstecz: true, prawy: html`` })}
    ${!w && html`${S.user.lists.length > 0 && html`<div class="pole-guzik pion"><label for="lista-imdb">Dodaj do listy</label><select id="lista-imdb" ${stop}>
        <option value="">Nowa lista (wpisz nazwę)</option>${S.user.lists.map(l => html`<option value="${l.id}" ${l === wybrana && { __html: 'selected' }}>${l.name}</option>`)}</select></div>`}
      <div class="pole-guzik pion" id="nowa-nazwa" ${wybrana && { __html: 'hidden' }}><label for="nazwa-imdb">Nazwa nowej listy</label><input id="nazwa-imdb" maxlength="60" value="${wybrana ? '' : i?.nazwa}" placeholder="Moja lista" ${stop}></div>
      ${S.user.lists.length > 0 && html`<p class="cicho">Do istniejącej listy dojdą tylko nowe tytuły.</p>`}
      ${i?.trwa && html`<p role="status">${i.razem ? `Szukam tytułów: ${i.zrobione} z ${i.razem}` : 'Szukam tytułów…'}</p>`}
      <h2>Wklej tytuły</h2>
      <form data-f="wklejone"><label class="notatka" for="wklejone">Po jednym w wierszu, najlepiej z rokiem</label>
        <textarea id="wklejone" name="tytuly" rows="6" required placeholder="Spartacus 2010" ${stop}>${i?.tekst}</textarea>
        <div class="akcje"><button class="guzik" ${stop}>Dodaj tytuły</button></div></form>
      <h2>Albo wczytaj plik z IMDb</h2>
      <ol class="kroki"><li>Na stronie imdb.com zaloguj się, otwórz swoją listę i wybierz eksport w prawym górnym rogu.</li>
      <li>Po chwili pobierz gotowy plik ze strony <a href="https://www.imdb.com/exports/" target="_blank" rel="noopener">imdb.com/exports</a> i wskaż go tutaj.</li></ol>
      <label class="guzik cichy">Wybierz plik<input type="file" data-p="imdb" hidden ${stop}></label>`}
    ${i?.blad && html`<p class="blad" role="alert">${i.blad}</p>`}
    ${w && html`<div class="wynik"><h2>${w.id ? `Lista „${w.nazwa}”` : 'Nic nie dodałem'}</h2><dl class="liczby">
        <div><dt>Dodane</dt><dd>${w.dodane}</dd></div><div><dt>Były już na liście</dt><dd>${w.byly}</dd></div></dl>
      ${w.pominiete.length > 0 && html`<details class="zwijane"><summary>Nie znalazłem w TMDB <b>${w.pominiete.length}</b>${ik('wdol')}</summary><ul class="proste">${w.pominiete.map(n => html`<li>${n}</li>`)}</ul><p class="cicho">Pojedynczych odcinków z IMDb nie wczytuję.</p></details>`}
      <div class="akcje"><a class="guzik" href="${w.id ? `#/lista/${w.id}` : '#/moje'}">${w.id ? 'Pokaż listę' : 'Gotowe'}</a></div></div>`}`;
}

export const oknoList = (typ, id) => html`<form method="dialog" class="okno"><h2>Listy</h2>
  ${S.user.lists.map(l => html`<label class="przelacznik"><input type="checkbox" data-l="${l.id}" data-k="${typ}:${id}" ${l.items.includes(`${typ}:${id}`) && { __html: 'checked' }}> ${l.name}</label>`)}
  <div class="pole-guzik"><label for="nlo">Nowa lista</label><input id="nlo" maxlength="60" placeholder="Nazwa listy"><button type="button" class="guzik cichy" data-a="nowa-lista-okno" data-k="${typ}:${id}">Dodaj</button></div>
  <button class="guzik">Gotowe</button></form>`;

export const oknoPytania = (tytul, tekst, tak) => html`<form method="dialog" class="okno"><h2>${tytul}</h2><p>${tekst}</p>
  <div class="akcje"><button class="guzik" value="tak">${tak}</button><button class="guzik cichy" value="nie">Anuluj</button></div></form>`;
