/**
 * Moje seriale: kopia na Dysku Google i e-maile o premierach.
 * Skrypt działa na Twoim koncie. Instrukcja: plik INSTRUKCJA.md, część „Dysk Google”.
 */
const ADRES_APLIKACJI = 'https://kgorski89-ai.github.io/moje-seriale/';

const FOLDER = 'Moje seriale (kopia)';
const PLIK = 'moje-seriale.json';
const ILE_TYGODNI = 8; // tyle starszych, cotygodniowych kopii zostaje

const OCENY = { 1: 'Nie podoba mi się', 2: 'Ani dobre, ani złe', 3: 'Jest OK', 4: 'Jest bardzo fajne' };
const STATUSY = { watching: 'Oglądam', planned: 'Obserwowane', paused: 'Wstrzymane', dropped: 'Porzucone', watched: 'Obejrzany' };

const wlasciwosci_ = () => PropertiesService.getScriptProperties();
const dzien_ = d => Utilities.formatDate(d || new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

/** Uruchom raz, przyciskiem „Uruchom” w edytorze. */
function uruchom() {
  folder_();
  klucz_();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'codziennie').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('codziennie').timeBased().everyDays(1).atHour(8).create();
  console.log('Gotowe. Teraz wybierz: Wdróż > Nowe wdrożenie > Aplikacja internetowa.');
}

function klucz_() {
  const w = wlasciwosci_();
  if (!w.getProperty('klucz')) w.setProperty('klucz', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  return w.getProperty('klucz');
}

function folder_() {
  const w = wlasciwosci_(), id = w.getProperty('folder');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* usunięty, zakładamy nowy */ } }
  const f = DriveApp.createFolder(FOLDER);
  w.setProperty('folder', f.getId());
  return f;
}

function plik_() {
  const it = folder_().getFilesByName(PLIK);
  return it.hasNext() ? it.next() : null;
}

/** Otwarcie adresu skryptu wysyła właścicielowi e-mail z linkiem łączącym telefon. Klucza nie widać na stronie. */
function doGet() {
  const w = wlasciwosci_(), teraz = Date.now();
  if (teraz - Number(w.getProperty('mailKiedy') || 0) > 2 * 60 * 1000) {
    w.setProperty('mailKiedy', String(teraz));
    const url = ScriptApp.getService().getUrl(), klucz = klucz_();
    const link = ADRES_APLIKACJI + '#/polacz/' + Utilities.base64EncodeWebSafe(JSON.stringify({ u: url, k: klucz })).replace(/=+$/, '');
    MailApp.sendEmail({
      to: Session.getEffectiveUser().getEmail(),
      subject: 'Moje seriale: połącz telefon',
      htmlBody: '<p>Otwórz ten link na telefonie, a aplikacja połączy się z kopią na Dysku Google:</p>' +
        '<p><a href="' + link + '">Połącz telefon</a></p>' +
        '<p>Możesz też wpisać dane ręcznie w ustawieniach aplikacji.<br>Adres skryptu: ' + url + '<br>Klucz połączenia: ' + klucz + '</p>' +
        '<p>Nie przesyłaj tej wiadomości nikomu: daje dostęp do Twojej kopii. Ten sam link przyda się po zmianie telefonu.</p>',
    });
  }
  return HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width"><p style="font:18px sans-serif;padding:24px">Wysłałem e-mail z linkiem do połączenia telefonu. Sprawdź swoją skrzynkę.</p>');
}

function doPost(e) {
  let wynik;
  const blokada = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (!d.klucz || d.klucz !== klucz_()) throw blad_('KLUCZ', 'Skrypt nie przyjmuje tego klucza połączenia.');
    blokada.waitLock(20000);
    const akcje = { stan: stan_, zapisz: zapisz_, odczytaj: odczytaj_ };
    if (!akcje[d.akcja]) throw blad_('AKCJA', 'Nieznane polecenie.');
    wynik = Object.assign({ ok: true }, akcje[d.akcja](d));
  } catch (x) {
    wynik = { ok: false, kod: x.kod || 'BLAD', blad: x.kod ? x.message : 'Błąd skryptu: ' + x.message };
  } finally { blokada.releaseLock(); }
  return ContentService.createTextOutput(JSON.stringify(wynik)).setMimeType(ContentService.MimeType.JSON);
}

function blad_(kod, tekst) { const e = new Error(tekst); e.kod = kod; return e; }

function stan_() {
  const w = wlasciwosci_();
  return { jest: Boolean(plik_()), liczba: Number(w.getProperty('liczba') || 0), kiedy: w.getProperty('kiedy') };
}

function zapisz_(d) {
  const w = wlasciwosci_(), b = d.biblioteka;
  if (!b || b.format !== 'moje-seriale') throw blad_('FORMAT', 'Nieprawidłowe dane kopii.');
  const plik = plik_(), bylo = Number(w.getProperty('liczba') || 0);
  // Pusty lub nowy telefon nie może po cichu zastąpić dużej kopii.
  if (plik && !d.wymus && bylo > 20 && d.liczba < bylo / 2) {
    throw blad_('MALO', 'W kopii na Dysku jest ' + bylo + ' obejrzanych pozycji, a w telefonie tylko ' + d.liczba + '.');
  }
  if (plik) tygodniowa_(plik);
  const tekst = JSON.stringify(b);
  if (plik) plik.setContent(tekst); else folder_().createFile(PLIK, tekst, 'application/json');
  w.setProperties({ liczba: String(d.liczba), kiedy: new Date().toISOString(), email: d.email === false ? 'nie' : 'tak' });
  if (d.tmdb) w.setProperty('tmdb', d.tmdb);
  try { arkusz_(b); } catch (x) { console.error('Arkusz: ' + x.message); }
  return {};
}

function odczytaj_() {
  const plik = plik_();
  if (!plik) throw blad_('BRAK', 'Na Dysku nie ma jeszcze kopii.');
  return { biblioteka: JSON.parse(plik.getBlob().getDataAsString('UTF-8')), tmdb: wlasciwosci_().getProperty('tmdb') };
}

function tygodniowa_(plik) {
  const f = folder_(), nazwa = 'kopia-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "YYYY-'tydzien'-ww") + '.json';
  if (f.getFilesByName(nazwa).hasNext()) return;
  plik.makeCopy(nazwa, f);
  const stare = [], it = f.getFiles();
  while (it.hasNext()) { const p = it.next(); if (/^kopia-\d{4}-tydzien-\d{2}\.json$/.test(p.getName())) stare.push(p); }
  stare.sort((a, b) => (a.getName() < b.getName() ? 1 : -1)).slice(ILE_TYGODNI).forEach(p => p.setTrashed(true));
}

/** Ta sama biblioteka w czytelnej postaci. */
function arkusz_(b) {
  const w = wlasciwosci_();
  let a = null;
  if (w.getProperty('arkusz')) { try { if (!DriveApp.getFileById(w.getProperty('arkusz')).isTrashed()) a = SpreadsheetApp.openById(w.getProperty('arkusz')); } catch (e) { /* usunięty */ } }
  if (!a) {
    a = SpreadsheetApp.create('Moje seriale');
    DriveApp.getFileById(a.getId()).moveTo(folder_());
    w.setProperty('arkusz', a.getId());
  }
  const wgTytulu = o => Object.keys(o).map(k => o[k]).sort((x, y) => x.title.localeCompare(y.title, 'pl'));
  const ile = s => Object.keys(s.seen || {}).reduce((n, k) => n + Object.keys(s.seen[k]).length, 0);
  karta_(a, 'Seriale', ['Tytuł', 'Rok', 'Status', 'Obejrzane odcinki', 'Ocena', 'Notatka', 'TMDB'],
    wgTytulu(b.shows).map(s => [s.title, s.year, STATUSY[s.status], ile(s), OCENY[s.rating], s.note, 'https://www.themoviedb.org/tv/' + s.id]));
  karta_(a, 'Filmy', ['Tytuł', 'Rok', 'Status', 'Seanse', 'Ocena', 'Notatka', 'TMDB'],
    wgTytulu(b.movies).map(m => [m.title, m.year, STATUSY[m.status], m.status === 'watched' ? m.plays || 1 : '', OCENY[m.rating], m.note, 'https://www.themoviedb.org/movie/' + m.id]));
  const wiersze = [];
  b.lists.forEach(l => l.items.forEach(k => {
    const c = k.split(':'), x = (c[0] === 'tv' ? b.shows : b.movies)[c[1]];
    if (x) wiersze.push([l.name, x.title, x.year, c[0] === 'tv' ? 'Serial' : 'Film']);
  }));
  karta_(a, 'Listy', ['Lista', 'Tytuł', 'Rok', 'Rodzaj'], wiersze);
}

function karta_(a, nazwa, naglowki, wiersze) {
  const k = a.getSheetByName(nazwa) || a.insertSheet(nazwa);
  // Apostrof chroni przed odczytaniem tytułu jako formuły.
  const czysty = v => (v === null || v === undefined ? '' : typeof v === 'string' && /^[=+\-@']/.test(v) ? "'" + v : v);
  const dane = [naglowki].concat(wiersze).map(r => r.map(czysty));
  k.clearContents();
  k.getRange(1, 1, dane.length, naglowki.length).setValues(dane);
  k.getRange(1, 1, 1, naglowki.length).setFontWeight('bold');
  k.setFrozenRows(1);
}

/** Codziennie rano: co ma premierę od ostatniego sprawdzenia do dziś. */
function codziennie() {
  const w = wlasciwosci_(), plik = plik_(), klucz = w.getProperty('tmdb');
  if (!plik || !klucz || w.getProperty('email') === 'nie') return;
  const dzis = dzien_(), od = w.getProperty('sprawdzone') || dzien_(new Date(Date.now() - 864e5));
  if (od >= dzis) return;
  const b = JSON.parse(plik.getBlob().getDataAsString('UTF-8'));
  const wOkresie = d => Boolean(d) && d > od && d <= dzis;
  const nowe = [];

  const seriale = Object.keys(b.shows).map(k => b.shows[k]).filter(s => (s.status === 'watching' || s.status === 'planned') && !s.ended);
  pobierz_(seriale.map(s => '/tv/' + s.id + '?language=pl-PL'), klucz).forEach((d, i) => {
    if (!d) return;
    const o = [d.next_episode_to_air, d.last_episode_to_air].filter(x => x && wOkresie(x.air_date))[0];
    if (o) nowe.push({ data: o.air_date, link: '#/serial/' + seriale[i].id, tytul: d.name, opis: (o.episode_number === 1 ? 'nowy sezon, ' : '') + 'sezon ' + o.season_number + ', odcinek ' + o.episode_number + (o.name ? ': ' + o.name : '') });
  });

  const filmy = Object.keys(b.movies).map(k => b.movies[k]).filter(m => m.status === 'planned');
  pobierz_(filmy.map(m => '/movie/' + m.id + '?language=pl-PL&append_to_response=release_dates'), klucz).forEach((d, i) => {
    if (!d) return;
    const pl = ((d.release_dates && d.release_dates.results || []).filter(r => r.iso_3166_1 === 'PL')[0] || {}).release_dates || [];
    const premiery = pl.filter(x => [2, 3, 4].indexOf(x.type) >= 0).map(x => ({ data: x.release_date.slice(0, 10), opis: x.type === 4 ? 'film dostępny online' : 'film w kinach' }));
    if (!premiery.length && d.release_date) premiery.push({ data: d.release_date, opis: 'premiera filmu' });
    const p = premiery.filter(x => wOkresie(x.data))[0];
    if (p) nowe.push({ data: p.data, link: '#/film/' + filmy[i].id, tytul: d.title, opis: p.opis });
  });

  if (nowe.length) {
    const h = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    nowe.sort((x, y) => (x.data < y.data ? -1 : x.data > y.data ? 1 : x.tytul.localeCompare(y.tytul, 'pl')));
    MailApp.sendEmail({
      to: Session.getEffectiveUser().getEmail(),
      subject: 'Premiery: ' + nowe.slice(0, 3).map(x => x.tytul).join(', ') + (nowe.length > 3 ? ' i inne (' + (nowe.length - 3) + ')' : ''),
      htmlBody: '<ul>' + nowe.map(x => '<li><a href="' + ADRES_APLIKACJI + x.link + '"><b>' + h(x.tytul) + '</b></a>: ' + h(x.opis) + (x.data !== dzis ? ' (' + x.data + ')' : '') + '</li>').join('') + '</ul>',
    });
  }
  w.setProperty('sprawdzone', dzis);
}

function pobierz_(sciezki, klucz) {
  const wynik = [];
  for (let i = 0; i < sciezki.length; i += 30) {
    if (i) Utilities.sleep(1100); // limit zapytań TMDB
    const zadania = sciezki.slice(i, i + 30).map(s => ({
      url: 'https://api.themoviedb.org/3' + s + (klucz.length > 60 ? '' : '&api_key=' + klucz),
      headers: klucz.length > 60 ? { Authorization: 'Bearer ' + klucz } : {},
      muteHttpExceptions: true,
    }));
    UrlFetchApp.fetchAll(zadania).forEach(r => wynik.push(r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null));
  }
  return wynik;
}
