import {
  S, wczytaj, zapisz, odswiezZDysku, zapiszUstawienia, zapewnijWpis, wpis, kat, zbior, teraz, liczbaObejrzanych,
} from './store.js';
import { pobierz, synchronizuj, sync, szukaj, polecenia, zapowiedzi, popularne, opisyOdcinkow, sprawdzKlucz } from './tmdb.js';
import { odcinki, wyemitowany, obejrzany, postep, kod, ile, ziarna, ulozPolecenia, dzis } from './logic.js';
import { importuj, nowyIdListy, usunPusty } from './importer.js';
import * as K from './backup.js';
import * as W from './views.js';
import { wstaw, html } from './html.js';

const { ui } = W;
const $ = s => document.querySelector(s);
const ekran = $('#ekran'), okno = $('#okno'), dymek = $('#dymek');

// ───────── Nawigacja ─────────

const trasa = () => location.hash.replace(/^#\/?/, '').split('/');
const przewiniecia = new Map();
const stos = [];

function rysuj() {
  const [a = '', b] = trasa();
  const widoki = {
    '': W.widokDalej, kalendarz: W.widokKalendarz, odkrywaj: W.widokOdkrywaj, moje: W.widokMoje, lista: () => W.widokLista(b),
    serial: () => W.widokSerial(b), film: () => W.widokFilm(b), ustawienia: W.widokUstawienia, import: W.widokImport,
  };
  // Zachowujemy wczytane plakaty, żeby nie migały przy każdym odhaczeniu.
  const obrazy = new Map([...ekran.querySelectorAll('img')].map(i => [i.src, i]));
  wstaw(ekran, (widoki[a] ?? W.widokDalej)());
  for (const i of ekran.querySelectorAll('img')) { const st = obrazy.get(i.src); if (st && st.className === i.className) { i.replaceWith(st); obrazy.delete(i.src); } }
  const glowna = ['', 'kalendarz', 'odkrywaj', 'moje'].includes(a) ? a : null;
  document.body.classList.toggle('bez-menu', !S.set.tmdbKey && a === '');
  for (const l of document.querySelectorAll('#menu a')) l.toggleAttribute('aria-current', l.dataset.m === glowna);
}

async function przejscie() {
  if (stos.length) przewiniecia.set(stos.at(-1), scrollY);
  const wstecz = stos.at(-2) === location.hash;
  if (wstecz) stos.pop(); else stos.push(location.hash);
  const [a = '', b] = trasa();
  if (a === 'polacz') return polaczZLinku(b);
  ui.bladSzczegolow = null;
  rysuj();
  scrollTo(0, wstecz ? przewiniecia.get(location.hash) ?? 0 : 0);
  if (a === 'serial' || a === 'film') wczytajSzczegoly(a === 'serial' ? 'tv' : 'movie', b);
  if (a === 'odkrywaj') wczytajOdkrywaj();
}

async function wczytajSzczegoly(typ, id) {
  const c = kat(typ, id);
  if (typ === 'tv' && c && !ui.otwarte.has(id)) {
    const n = postep(wpis('tv', id) ?? { seen: {} }, c).nast;
    ui.otwarte.set(id, new Set(n && wpis('tv', id)?.status ? [n.s] : []));
    rysuj();
  }
  if (c && Date.now() - c.at < 6 * 36e5) return;
  try {
    await pobierz(typ, id);
    if (trasa()[1] === id) { if (c) rysuj(); else await wczytajSzczegoly(typ, id), rysuj(); }
  } catch (e) {
    if (!c && trasa()[1] === id) { ui.bladSzczegolow = e.message; rysuj(); }
  }
}

// ───────── Odkrywaj ─────────

const odswiezOdkrywaj = () => { const el = $('#odkrywaj'); if (el) wstaw(el, W.trescOdkrywaj()); };
let recDla = null;

async function wczytajOdkrywaj() {
  if (!S.set.tmdbKey || ui.ladujeOdkrywaj) return;
  ui.ladujeOdkrywaj = true; ui.blad = null;
  const probuj = async fn => { try { await fn(); odswiezOdkrywaj(); } catch (e) { ui.blad = e.message; } };
  const stan = `${dzis()}/${S.user.updatedAt}`;
  await Promise.all([
    !ui.zap && probuj(async () => { ui.zap = await zapowiedzi(); }),
    !ui.pop && probuj(async () => { ui.pop = await popularne(); }),
    recDla !== stan && probuj(async () => {
      const wynik = {};
      for (const typ of ['tv', 'movie']) {
        const pary = await Promise.all(ziarna(S.user, typ, S.cat).map(async ziarno => {
          try { return { ziarno, items: await polecenia(typ, ziarno.w.id) }; } catch { return { ziarno, items: [] }; }
        }));
        wynik[typ] = ulozPolecenia(S.user, S.cat, pary, typ);
      }
      ui.rec = wynik; recDla = stan;
    }),
  ]);
  ui.ladujeOdkrywaj = false;
  odswiezOdkrywaj();
}

let zegarSzukania, nrSzukania = 0;
function szukajZaChwile(q) {
  ui.q = q; ui.wyniki = null; ui.blad = null;
  clearTimeout(zegarSzukania);
  odswiezOdkrywaj();
  if (q.trim().length < 2) return;
  const nr = ++nrSzukania;
  zegarSzukania = setTimeout(async () => {
    try { const w = await szukaj(q.trim()); if (nr === nrSzukania) ui.wyniki = w; }
    catch (e) { if (nr === nrSzukania) ui.blad = e.message; }
    if (nr === nrSzukania) odswiezOdkrywaj();
  }, 300);
}

const skrotZListy = (typ, id) => [...(ui.wyniki ?? []), ...(ui.rec?.[typ] ?? []), ...(ui.zap?.filmy ?? []), ...(ui.zap?.seriale ?? []), ...(ui.pop?.seriale ?? []), ...(ui.pop?.filmy ?? [])]
  .find(x => x.typ === typ && String(x.id) === String(id));

// ───────── Dymek z „Cofnij” i okna ─────────

let zegarDymka;
function powiedz(tekst, ...akcje) {
  wstaw(dymek, html`<span>${tekst}</span>${akcje.map((a, i) => html`<button data-i="${i}">${a.n}</button>`)}`);
  dymek.classList.add('widac');
  dymek.onclick = e => { const b = e.target.closest('button'); if (!b) return; dymek.classList.remove('widac'); akcje[b.dataset.i].fn(); };
  clearTimeout(zegarDymka);
  zegarDymka = setTimeout(() => dymek.classList.remove('widac'), akcje.length ? 7000 : 3500);
}

function zapytaj(tytul, tekst, tak) {
  wstaw(okno, W.oknoPytania(tytul, tekst, tak));
  okno.returnValue = '';
  okno.showModal();
  return new Promise(r => okno.addEventListener('close', () => r(okno.returnValue === 'tak'), { once: true }));
}

// Zmienia jeden wpis i pozwala to cofnąć.
function zmien(typ, id, fn, tekst, ...dodatkowe) {
  const przed = structuredClone(wpis(typ, id)), listy = structuredClone(S.user.lists);
  fn(zapewnijWpis(typ, id, skrotZListy(typ, id)));
  usunPusty(typ, id);
  zapisz(); rysuj(); odswiezOdkrywaj();
  if (tekst) {
    powiedz(tekst, ...dodatkowe, { n: 'Cofnij', fn: () => {
      if (przed) zbior(typ)[id] = przed; else delete zbior(typ)[id];
      S.user.lists = listy;
      zapisz(); rysuj();
    } });
  }
}

const zaznacz = (w, lista) => {
  for (const x of lista) (w.seen[x.s] ??= {})[x.e] ??= teraz();
  w.status = 'watching';
};
const odznacz = (w, lista) => {
  for (const x of lista) { delete w.seen[x.s]?.[x.e]; if (w.seen[x.s] && !Object.keys(w.seen[x.s]).length) delete w.seen[x.s]; }
};
const zSezonu = (c, n) => c.seasons.find(s => s.n === n).eps.map(e => ({ s: n, e: e.n, air: e.air }));

// ───────── Akcje przycisków ─────────

const akcje = {
  wstecz() { if (stos.length > 1) history.back(); else location.replace('#/'); },
  ponow() { ui.bladSzczegolow = null; rysuj(); const [a, b] = trasa(); wczytajSzczegoly(a === 'serial' ? 'tv' : 'movie', b); },

  odcinek({ id, s, e }, el) {
    s = Number(s); e = Number(e);
    const c = kat('tv', id), jest = obejrzany(wpis('tv', id), s, e);
    if (jest) return zmien('tv', id, w => odznacz(w, [{ s, e }]), `Odznaczono ${kod(s, e)}`);
    const wczesniej = s === 0 ? [] : odcinki(c).filter(x => (x.s < s || (x.s === s && x.e < e)) && wyemitowany(x, c) && !obejrzany(wpis('tv', id), x.s, x.e));
    const tak = () => zmien('tv', id, w => zaznacz(w, [{ s, e }]), `Obejrzany ${kod(s, e)}`,
      ...(wczesniej.length ? [{ n: `Zaznacz też ${wczesniej.length} wcześniej`, fn: () => akcje.zaznaczListe(id, wczesniej) }] : []));
    const karta = el.closest('.karta');
    if (karta) { el.classList.add('jest'); setTimeout(tak, 260); } else tak();
  },
  zaznaczListe(id, lista) { zmien('tv', id, w => zaznacz(w, lista), `Zaznaczono ${ile(lista.length, 'odcinek', 'odcinki', 'odcinków')}`); },
  luki({ id }) { akcje.zaznaczListe(id, postep(wpis('tv', id), kat('tv', id)).luki); },
  sezon({ id, s }) {
    const c = kat('tv', id), w = wpis('tv', id);
    const l = zSezonu(c, Number(s)).filter(x => wyemitowany(x, c) || obejrzany(w, x.s, x.e));
    const brak = l.filter(x => !obejrzany(w, x.s, x.e));
    if (brak.length) akcje.zaznaczListe(id, brak);
    else zmien('tv', id, x => odznacz(x, l), Number(s) ? `Odznaczono sezon ${s}` : 'Odznaczono odcinki specjalne');
  },
  caly({ id }) {
    const c = kat('tv', id), w = wpis('tv', id);
    const l = odcinki(c).filter(x => wyemitowany(x, c) || obejrzany(w, x.s, x.e));
    const brak = l.filter(x => !obejrzany(w, x.s, x.e));
    if (brak.length) akcje.zaznaczListe(id, brak); else zmien('tv', id, x => odznacz(x, l), 'Odznaczono cały serial');
  },
  rozwin({ id, s }) {
    const z = ui.otwarte.get(id) ?? new Set(); ui.otwarte.set(id, z);
    if (!z.delete(Number(s))) z.add(Number(s));
    rysuj();
  },
  async opis({ id, s, e }) {
    const k = `${id}/${s}/${e}`;
    if (ui.opis.delete(k)) return rysuj();
    ui.opis.set(k, 'Wczytuję opis…'); rysuj();
    try { const o = (await opisyOdcinkow(id, s))[e]; if (ui.opis.has(k)) ui.opis.set(k, o || 'Ten odcinek nie ma jeszcze opisu.'); }
    catch (x) { ui.opis.set(k, x.message); }
    rysuj();
  },
  status({ id, v }) {
    if (wpis('tv', id)?.status === v) return;
    zmien('tv', id, w => { w.status = v; }, { planned: 'Obserwujesz ten serial', watching: 'Przeniesiono do oglądanych', paused: 'Serial wstrzymany', dropped: 'Serial porzucony' }[v]);
  },
  obserwuj({ typ, id }) {
    const w = wpis(typ, id);
    if (w?.status === 'planned') return zmien(typ, id, x => { x.status = null; }, 'Usunięto z obserwowanych');
    if (w?.status) { location.hash = `#/${typ === 'tv' ? 'serial' : 'film'}/${id}`; return; }
    zmien(typ, id, x => { x.status = 'planned'; }, 'Dodano do obserwowanych');
    if (!kat(typ, id)) pobierz(typ, id).catch(() => {});
  },
  film({ id }) {
    if (wpis('movie', id)?.status === 'watched') zmien('movie', id, w => { w.status = null; delete w.plays; delete w.seenAt; }, 'Odznaczono film');
    else zmien('movie', id, w => { w.status = 'watched'; w.plays = 1; w.seenAt = teraz(); }, 'Film obejrzany');
  },
  powtorka({ id }) { zmien('movie', id, w => { w.plays = (w.plays || 1) + 1; w.seenAt = teraz(); }, 'Dopisano kolejny seans'); },
  ocena({ typ, id, v }) { v = Number(v); zmien(typ, id, w => { w.rating = w.rating === v ? null : v; }); },
  usun({ typ, id }) {
    zmien(typ, id, () => { delete zbior(typ)[id]; for (const l of S.user.lists) l.items = l.items.filter(k => k !== `${typ}:${id}`); }, 'Usunięto z biblioteki');
  },
  ukryj({ typ, id }) {
    S.user.hidden[`${typ}:${id}`] = 1; zapisz();
    const x = ui.rec[typ].find(y => String(y.id) === id), i = ui.rec[typ].indexOf(x);
    ui.rec[typ].splice(i, 1); odswiezOdkrywaj();
    powiedz('Nie będę polecać tego tytułu', { n: 'Cofnij', fn: () => { delete S.user.hidden[`${typ}:${id}`]; ui.rec[typ].splice(i, 0, x); zapisz(); odswiezOdkrywaj(); } });
  },

  zakladka({ k }) { ui.moje.zakladka = k; ui.moje.szuk = ''; rysuj(); },
  grupa({ k }) { ui.moje[ui.moje.zakladka === 'tv' ? 'grupaTv' : 'grupaFilm'] = k; rysuj(); },
  listy({ typ, id }) { wstaw(okno, W.oknoList(typ, id)); okno.showModal(); okno.addEventListener('close', rysuj, { once: true }); },
  'nowa-lista-okno'({ k }) {
    const n = $('#nlo').value.trim(); if (!n) return $('#nlo').focus();
    const [typ, id] = k.split(':'); zapewnijWpis(typ, id);
    S.user.lists.push({ id: nowyIdListy(), name: n, items: [k] }); zapisz(); wstaw(okno, W.oknoList(typ, id));
  },
  'usun-liste'({ id }) {
    const i = S.user.lists.findIndex(l => l.id === id), l = S.user.lists[i];
    S.user.lists.splice(i, 1); zapisz(); ui.moje.zakladka = 'listy'; location.replace('#/moje');
    powiedz(`Usunięto listę „${l.name}”`, { n: 'Cofnij', fn: () => { S.user.lists.splice(i, 0, l); zapisz(); rysuj(); } });
  },

  async 'kopia-teraz'() {
    powiedz('Zapisuję kopię…');
    try { await K.kopia(); powiedz('Kopia zapisana na Dysku Google'); }
    catch (e) {
      if (e.kod === 'MALO' && await zapytaj('Zastąpić większą kopię?', e.message, 'Zastąp')) {
        try { await K.kopia({ wymus: true }); powiedz('Kopia zapisana na Dysku Google'); } catch (x) { powiedz(x.message); }
      } else if (e.kod !== 'MALO') powiedz(e.message);
    }
    rysuj();
  },
  async przywroc() {
    if (!await zapytaj('Przywrócić bibliotekę z kopii?', 'Dane w telefonie zostaną zastąpione tymi z Dysku Google.', 'Przywróć')) return;
    try { await K.przywroc(); powiedz('Biblioteka przywrócona'); location.hash = '#/'; pelnaSynchronizacja(); } catch (e) { powiedz(e.message); }
  },
  async rozlacz() {
    if (!await zapytaj('Odłączyć Dysk Google?', 'Nowe kopie nie będą powstawać. Dotychczasowe zostaną na Dysku.', 'Odłącz')) return;
    await zapiszUstawienia({ kopiaUrl: null, kopiaKlucz: null, kopiaKiedy: null, kopiaDane: null, kopiaBlad: null }); rysuj();
  },
  eksport() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S.user)], { type: 'application/json' }));
    a.download = `moje-seriale-${dzis()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
};

// ───────── Formularze i pliki ─────────

const formularze = {
  async klucz(f) {
    const k = f.klucz.value.trim(), blad = f.querySelector('.blad');
    blad.textContent = '';
    try { await sprawdzKlucz(k); } catch (e) { blad.textContent = e.message; return; }
    const pierwszy = !S.set.tmdbKey;
    await zapiszUstawienia({ tmdbKey: k });
    powiedz('Klucz działa'); if (pierwszy) location.hash = '#/'; rysuj(); pelnaSynchronizacja();
  },
  async polacz(f) {
    const blad = f.querySelector('.blad'); blad.textContent = '';
    try { await poPolaczeniu(await K.polacz(f.url.value.trim(), f.klucz.value.trim())); } catch (e) { blad.textContent = e.message; }
  },
  szukaj() { document.activeElement?.blur(); },
  nic() { document.activeElement?.blur(); },
  'nowa-lista'(f) {
    const n = f.nazwa.value.trim(); if (!n) return;
    S.user.lists.push({ id: nowyIdListy(), name: n, items: [] }); zapisz(); rysuj();
  },
};

const pliki = {
  async trakt(lista) {
    if (!S.set.tmdbKey) { ui.import = { blad: 'Najpierw zapisz klucz TMDB na ekranie startowym.' }; return rysuj(); }
    ui.import = { trwa: true }; rysuj();
    try { ui.import = { wynik: await importuj(lista) }; } catch (e) { ui.import = { blad: e.message }; }
    rysuj(); pelnaSynchronizacja();
  },
  async kopia([p]) {
    try {
      const b = JSON.parse(await p.text());
      if (!await zapytaj('Wczytać ten plik?', 'Dane w telefonie zostaną zastąpione zawartością pliku.', 'Wczytaj')) return;
      await K.wczytajBiblioteke(b); await zapisz(); powiedz('Plik wczytany'); location.hash = '#/'; pelnaSynchronizacja();
    } catch (e) { powiedz(e instanceof SyntaxError ? 'To nie jest plik kopii tej aplikacji.' : e.message); }
  },
};

async function polaczZLinku(kodLinku) {
  // Usuwamy klucz z paska adresu i historii.
  history.replaceState(null, '', '#/ustawienia'); stos[stos.length - 1] = location.hash;
  rysuj();
  try { const { url, klucz } = K.linkZDanych(kodLinku); await poPolaczeniu(await K.polacz(url, klucz)); }
  catch (e) { powiedz(e instanceof SyntaxError || e.name === 'InvalidCharacterError' ? 'Ten link jest niepełny. Skopiuj go z e-maila w całości.' : e.message); }
}

async function poPolaczeniu(stan) {
  rysuj();
  if (stan.jest && !liczbaObejrzanych()) {
    if (await zapytaj('Znalazłem kopię', `Na Dysku jest biblioteka: ${ile(stan.liczba, 'obejrzana pozycja', 'obejrzane pozycje', 'obejrzanych pozycji')}. Wczytać ją na ten telefon?`, 'Wczytaj')) {
      await K.przywroc(); powiedz('Biblioteka wczytana'); location.hash = '#/'; rysuj(); pelnaSynchronizacja();
    }
  } else { powiedz('Połączono z Dyskiem Google'); if (S.user.updatedAt && await K.kopiaCodzienna()) rysuj(); }
}

// ───────── Zdarzenia ─────────

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b && !b.disabled) { e.preventDefault(); akcje[b.dataset.a](b.dataset, b); }
});
document.addEventListener('submit', e => { const f = e.target.dataset.f; if (f) { e.preventDefault(); formularze[f](e.target); } });
document.addEventListener('input', e => {
  if (e.target.id === 'q') szukajZaChwile(e.target.value);
  if (e.target.id === 'szuk-moje') { ui.moje.szuk = e.target.value; wstaw($('#lista-moje'), W.listaMoje()); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.p && t.files.length) { pliki[t.dataset.p]([...t.files]); t.value = ''; }
  if (t.dataset.n) {
    const [typ, id] = t.dataset.n.split(':'), tekst = t.value.trim();
    if (tekst || wpis(typ, id)) { zapewnijWpis(typ, id).note = tekst || undefined; usunPusty(typ, id); zapisz(); }
  }
  if (t.dataset.z === 'email') { zapiszUstawienia({ email: t.checked }); K.kopia().catch(x => powiedz(x.message)); }
  if (t.dataset.l) {
    const l = S.user.lists.find(x => x.id === t.dataset.l), k = t.dataset.k, [typ, id] = k.split(':');
    if (t.checked) { zapewnijWpis(typ, id); l.items.push(k); } else { l.items = l.items.filter(x => x !== k); usunPusty(typ, id); }
    zapisz();
  }
});
document.addEventListener('toggle', e => { if (e.target.dataset?.t === 'dawno') ui.dawno = e.target.open; }, true);
document.addEventListener('error', e => { if (e.target.matches?.('img.plakat')) e.target.classList.add('nie-ma'); }, true);
addEventListener('hashchange', przejscie);

let zegarKopii;
addEventListener('zmiana-danych', () => { clearTimeout(zegarKopii); zegarKopii = setTimeout(K.kopiaCodzienna, 30000); });
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;
  if (await odswiezZDysku()) rysuj();
  K.kopiaCodzienna(); pelnaSynchronizacja();
});

async function pelnaSynchronizacja() {
  let n = 0;
  await synchronizuj(() => {
    const el = $('#sync'); if (el) wstaw(el, W.pasekSync());
    if (++n % 20 === 0 && trasa()[0] === '') rysuj();
  });
  if (n > 1) recDla = null; // świeże dane o odcinkach mogą zmienić polecenia
  if (n && ['', 'kalendarz', 'moje'].includes(trasa()[0])) rysuj();
}

history.scrollRestoration = 'manual';
await wczytaj();
await przejscie();
document.body.classList.remove('start');
K.kopiaCodzienna();
pelnaSynchronizacja();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
