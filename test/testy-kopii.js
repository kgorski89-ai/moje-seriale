// Prawdziwy skrypt google/kopia.gs uruchomiony na atrapach usług Google i podłączony do aplikacji.
export default async function testy() {
  const { S, zapiszUstawienia, liczbaObejrzanych } = await import('/js/store.js');
  const K = await import('/js/backup.js');
  const { dzis, plusDni } = await import('/js/logic.js');
  const cz = ms => new Promise(r => setTimeout(r, ms));
  const w = [], ok = (n, a, b) => w.push(`${JSON.stringify(a) === JSON.stringify(b) ? 'OK  ' : 'BŁĄD'} ${n}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` jest ${JSON.stringify(a)}, miało być ${JSON.stringify(b)}`}`);

  // Atrapy
  const wl = {}, pliki = [], maile = [], arkusz = {}; let nr = 0, przesun = 0;
  const it = l => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
  const plik = (nazwa, tresc) => { const p = { id: `p${++nr}`, nazwa, tresc, kosz: false, getName: () => p.nazwa, setContent: t => { p.tresc = t; }, getBlob: () => ({ getDataAsString: () => p.tresc }), makeCopy: n => { const k = plik(n, p.tresc); pliki.push(k); return k; }, isTrashed: () => p.kosz, setTrashed: v => { p.kosz = v; }, moveTo: () => p, getId: () => p.id }; return p; };
  const zywe = () => pliki.filter(p => !p.kosz);
  const folder = { getId: () => 'f', isTrashed: () => false, getFiles: () => it(zywe()), getFilesByName: n => it(zywe().filter(p => p.nazwa === n)), createFile: (n, t) => { const p = plik(n, t); pliki.push(p); return p; } };
  const karta = n => { arkusz[n] ??= []; return { clearContents: () => { arkusz[n] = []; }, getRange: (r, c, h, sz) => ({ setValues: v => { if (v.length !== h || v.some(x => x.length !== sz)) throw new Error('zły rozmiar'); arkusz[n] = v; }, setFontWeight() {} }), setFrozenRows() {} }; };
  const skoroszyt = { getId: () => 'a', getSheetByName: n => (arkusz[n] ? karta(n) : null), insertSheet: karta };
  const Data = class extends Date { constructor(...a) { a.length ? super(...a) : super(Date.now() + przesun * 864e5); } static now() { return Date.now() + przesun * 864e5; } };
  const uslugi = {
    Date: Data, console: { log() {}, error: x => w.push(`BŁĄD skryptu: ${x}`) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => wl[k] ?? null, setProperty: (k, v) => { wl[k] = v; }, setProperties: o => Object.assign(wl, o) }) },
    Session: { getScriptTimeZone: () => '', getEffectiveUser: () => ({ getEmail: () => 'ja@example.com' }) },
    Utilities: { formatDate: (d, s, f) => (f === 'yyyy-MM-dd' ? dzis(d) : `${d.getFullYear()}-tydzien-${String(Math.min(52, Math.ceil(((d - new Date(d.getFullYear(), 0, 1)) / 864e5 + 1) / 7))).padStart(2, '0')}`), getUuid: () => crypto.randomUUID(), sleep() {}, base64EncodeWebSafe: t => btoa(t).replace(/\+/g, '-').replace(/\//g, '_') },
    DriveApp: { createFolder: () => folder, getFolderById: () => folder, getFileById: () => plik('arkusz') }, SpreadsheetApp: { create: () => skoroszyt, openById: () => skoroszyt },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: n => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create: () => { wl.wyzwalacz = n; } }) }) }) }), getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/ABC_1-2/exec' }) },
    MailApp: { sendEmail: m => maile.push(m) }, HtmlService: { createHtmlOutput: h => h },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { createTextOutput: t => ({ setMimeType: () => t }), MimeType: {} },
    UrlFetchApp: { fetchAll: l => l.map(z => { const x = new XMLHttpRequest(); x.open('GET', z.url.replace('https://api.themoviedb.org/3', '/mock/3'), false); x.send(); return { getResponseCode: () => x.status, getContentText: () => x.responseText }; }) },
  };
  const kodGs = await (await fetch('/google/kopia.gs')).text();
  const G = new Function(...Object.keys(uslugi), `${kodGs}; return { uruchom, doGet, doPost, codziennie };`)(...Object.values(uslugi));
  const prawdziwy = window.fetch; let wyslane = 0;
  window.fetch = async (u, o) => (String(u).startsWith('https://script.google.com/') ? (wyslane++, new Response(G.doPost({ postData: { contents: o.body } }))) : prawdziwy(u, o));

  try {
    G.uruchom(); ok('codzienny wyzwalacz', wl.wyzwalacz, 'codziennie');
    const strona = G.doGet(); G.doGet();
    ok('jeden e-mail z linkiem', [maile.length, maile[0].subject], [1, 'Moje seriale: połącz telefon']);
    ok('klucza nie widać na stronie', strona.includes(wl.klucz), false);
    const link = maile[0].htmlBody.match(/href="([^"]+)"/)[1];

    // Złe dane
    await zapiszUstawienia({ kopiaUrl: null, kopiaKlucz: null, kopiaKiedy: null, kopiaDane: null });
    ok('zły klucz', await K.polacz('https://script.google.com/macros/s/ABC_1-2/exec', 'zly').catch(e => e.message), 'Skrypt nie przyjmuje tego klucza połączenia.');

    // Połączenie linkiem i pierwsza kopia
    location.hash = link.split('#')[1]; await cz(600);
    ok('połączono linkiem', [S.set.kopiaUrl, S.set.kopiaKlucz === wl.klucz, location.hash], ['https://script.google.com/macros/s/ABC_1-2/exec', true, '#/ustawienia']);
    const kopia = () => JSON.parse(pliki.find(p => p.nazwa === 'moje-seriale.json').tresc);
    ok('kopia zgodna z telefonem', JSON.stringify(kopia()) === JSON.stringify(S.user), true);
    ok('klucz TMDB nie trafia do pliku', pliki.some(p => p.tresc.includes('"test"')), false);
    ok('arkusz', [arkusz.Seriale[0][0], arkusz.Seriale.length - 1, arkusz.Filmy.length - 1, arkusz.Listy.length - 1], ['Tytuł', Object.keys(S.user.shows).length, Object.keys(S.user.movies).length, 2]);
    ok('arkusz: wiersz', arkusz.Seriale.find(r => r[0] === 'Latarnik z Rozewia').slice(2, 5), ['Oglądam', 18, 'Jest bardzo fajne']);

    // Raz dziennie
    let n = wyslane; S.user.updatedAt++; ok('druga kopia tego dnia', [await K.kopiaCodzienna(), wyslane - n], [false, 0]);
    await zapiszUstawienia({ kopiaKiedy: Date.now() - 864e5 }); ok('kopia następnego dnia', [await K.kopiaCodzienna(), wyslane - n], [true, 1]);
    await zapiszUstawienia({ kopiaKiedy: Date.now() - 864e5 }); ok('bez zmian nie ma kopii', await K.kopiaCodzienna(), false);

    // Nowy telefon: ochrona kopii i przywracanie
    const wzor = structuredClone(S.user), liczba = liczbaObejrzanych();
    Object.assign(S.user, { shows: {}, movies: {}, lists: [], updatedAt: Date.now() });
    ok('pusta biblioteka nie zastąpi kopii', await K.kopia().catch(e => e.kod), 'MALO');
    await zapiszUstawienia({ kopiaUrl: null, kopiaKlucz: null, tmdbKey: null });
    location.hash = link.split('#')[1]; await cz(500);
    const o = document.querySelector('#okno'); ok('propozycja wczytania', [o.open, o.textContent.includes(liczba.toLocaleString('pl-PL'))], [true, true]);
    // Schowany panel przeglądarki opóźnia zdarzenie „close”, dlatego czekamy na wynik (klucz zapisuje się na końcu), a nie stały czas.
    o.querySelector('[value=tak]').click(); for (let i = 0; i < 60 && !S.set.tmdbKey; i++) await cz(100); await cz(200);
    ok('biblioteka i klucz przywrócone', [JSON.stringify(S.user.shows) === JSON.stringify(wzor.shows), JSON.stringify(S.user.movies) === JSON.stringify(wzor.movies), S.set.tmdbKey], [true, true, 'test']);

    // Kopie tygodniowe
    for (let t = 0; t < 12; t++) { przesun = t * 7; await K.kopia(); }
    ok('zostaje 8 kopii tygodniowych', zywe().filter(p => p.nazwa.startsWith('kopia-')).length <= 8, true); przesun = 0;

    // E-maile o premierach
    maile.length = 0; G.codziennie(); const pierwsze = maile.length; G.codziennie();
    ok('sprawdzanie raz dziennie', maile.length, pierwsze);
    wl.sprawdzone = plusDni(dzis(), 1); przesun = 2; G.codziennie();
    ok('e-mail o premierze', [maile.length - pierwsze, maile.at(-1)?.subject], [1, 'Premiery: Detektyw Wrona']);
    ok('treść e-maila', maile.at(-1)?.htmlBody.replace(/<[^>]+>/g, ''), 'Detektyw Wrona: nowy sezon, sezon 2, odcinek 1: Rozdział 1');
    wl.sprawdzone = plusDni(dzis(), 20); przesun = 21; G.codziennie();
    ok('e-mail o filmie', maile.at(-1)?.htmlBody.includes('Powrót na orbitę</b></a>: film w kinach'), true);
    const m = maile.length; przesun = 30; await zapiszUstawienia({ email: false }); await K.kopia(); G.codziennie(); ok('wyłączone e-maile', maile.length, m);
    await zapiszUstawienia({ email: true });
  } finally { window.fetch = prawdziwy; przesun = 0; await zapiszUstawienia({ kopiaUrl: null, kopiaKlucz: null, kopiaKiedy: null, kopiaDane: null }); }
  return w;
}
