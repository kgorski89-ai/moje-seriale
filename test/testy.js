// Testy w przeglądarce: otwórz podgląd (test/serwer.py), a w konsoli wpisz:
//   (await import('/test/testy.js')).default()
export default async function testy() {
  const { S, zapiszUstawienia } = await import('/js/store.js');
  await zapiszUstawienia({ tmdbKey: 'test' }); // klucz przyjmowany tylko przez test/serwer.py
  const L = await import('/js/logic.js');
  const cz = ms => new Promise(r => setTimeout(r, ms));
  const q = s => document.querySelector(s), klik = async (s, ms = 60) => { const e = typeof s === 'string' ? q(s) : s; if (!e) throw new Error(`brak ${s}`); e.click(); await cz(ms); };
  const idz = async (h, ms = 250) => { location.hash = h; await cz(ms); };
  const dymek = i => q(`#dymek button[data-i="${i}"]`);
  const w = [], ok = (n, a, b) => w.push(`${JSON.stringify(a) === JSON.stringify(b) ? 'OK  ' : 'BŁĄD'} ${n}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` jest ${JSON.stringify(a)}, miało być ${JSON.stringify(b)}`}`);
  const ile = id => { const s = S.user.shows[id]; return s ? Object.values(s.seen).reduce((n, x) => n + Object.keys(x).length, 0) : null; };

  // Czysty stan i import z pliku ZIP
  const plik = async (typ, n, u) => { const dt = new DataTransfer(); dt.items.add(new File([await (await fetch(u)).blob()], n)); const i = q(`[data-p=${typ}]`); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); };
  Object.assign(S.user, { shows: {}, movies: {}, lists: [], hidden: {} });
  const V = await import('/js/views.js');
  for (const proba of [1, 2]) {
    V.ui.import = undefined; await idz('#/moje'); await idz('#/import'); await plik('trakt', 't.zip', '/mock/trakt.zip'); await cz(2500);
    ok(`import ${proba}: seriale`, Object.values(S.user.shows).filter(x => Object.keys(x.seen).length).length, 8);
    ok(`import ${proba}: odcinki`, L.statystyki(S.user, S.cat).odcinki, 197);
    ok(`import ${proba}: seanse filmu`, S.user.movies[201].plays, 2);
    ok(`import ${proba}: film po IMDb`, S.user.movies[209]?.status, 'watched');
    ok(`import ${proba}: pominięte`, V.ui.import.wynik.pominiete, ['Zaginiony film (1999)']);
    ok(`import ${proba}: lista`, S.user.lists.map(l => [l.name, l.items]), [['Na święta', ['movie:202', 'tv:103']]]);
    ok(`import ${proba}: oceny 9,7,3`, [101, 103, 108].map(i => S.user.shows[i].rating), [4, 3, 1]);
    ok(`import ${proba}: porzucony`, S.user.shows[108].status, 'dropped');
    ok(`import ${proba}: obserwowane`, [S.user.shows[107].status, S.user.movies[203].status], ['planned', 'planned']);
  }
  ok('grupy', [101, 102, 103, 104, 105, 107].map(i => L.grupa(S.user.shows[i], S.cat.get(`tv:${i}`))), ['trwa', 'trwa', 'ukonczony', 'biezacy', 'biezacy', 'planned']);

  // Co dalej: odhaczenie i cofnięcie
  await idz('#/');
  await klik('.karta .hak', 400);
  ok('następny odcinek zaznaczony', [ile(101), q('.karta .odc b').textContent], [19, 'S03E04']);
  await klik(dymek(0)); ok('cofnięcie', ile(101), 18);

  // Odcinek z pominięciem wcześniejszych
  await idz('#/serial/102');
  await klik('[data-a=odcinek][data-s="2"][data-e="5"]'); ok('sam odcinek 5', ile(102), 11);
  ok('propozycja wcześniejszych', dymek(0).textContent, 'Zaznacz też 4 wcześniej');
  await klik(dymek(0)); ok('do tego odcinka', ile(102), 15);
  await klik('[data-a=sezon][data-s="2"]'); ok('cały sezon', ile(102), 20);
  await klik('[data-a=sezon][data-s="2"]'); ok('odznaczony sezon', ile(102), 10);
  await klik('[data-a=caly]'); ok('cały serial', ile(102), 20);
  await klik(dymek(0)); ok('cofnięcie całego', ile(102), 10);

  // Cały serial spoza biblioteki, 22 sezony, przyszłe odcinki nietknięte
  await idz('#/serial/113', 700); await klik('[data-a=caly]'); ok('serial spoza biblioteki', [ile(113), S.user.shows[113].status, L.grupa(S.user.shows[113], S.cat.get('tv:113'))], [12, 'watching', 'ukonczony']);
  await idz('#/serial/106'); await klik('[data-a=caly]'); const e106 = L.odcinki(S.cat.get('tv:106'));
  ok('22 sezony', [e106.length, ile(106)], [484, e106.filter(x => x.air <= L.dzis()).length]);
  await idz('#/serial/104'); await klik('[data-a=caly]'); ok('przyszłe odcinki niezaznaczone', [ile(104), S.cat.get('tv:104').seasons.length], [0, 2]);
  await klik(dymek(0));

  // Luki
  await idz('#/serial/105'); ok('luka widoczna', q('.luki').textContent.includes('1 nieoznaczony odcinek'), true);
  await klik('[data-a=luki]'); ok('luka uzupełniona', [ile(105), Boolean(q('.luki'))], [9, false]);
  await klik('[data-a=rozwin][data-s="1"]'); await klik('[data-a=opis][data-e="2"]', 400); ok('opis odcinka po angielsku', q('.odc-opis')?.textContent, 'English episode overview.');

  // Film, ocena, notatka
  await idz('#/film/207', 600); await klik('.akcje [data-a=obserwuj]'); ok('film obserwowany', S.user.movies[207].status, 'planned');
  await klik('[data-a=film]'); await klik('[data-a=powtorka]'); ok('film dwa razy', [S.user.movies[207].status, S.user.movies[207].plays], ['watched', 2]);
  await klik('[data-a=ocena][data-v="2"]'); ok('ocena', S.user.movies[207].rating, 2);
  await klik('[data-a=ocena][data-v="2"]'); ok('ocena zdjęta', S.user.movies[207].rating, null);
  await klik('[data-a=film]'); ok('odznaczony pusty film znika', S.user.movies[207], undefined);

  // Listy
  await klik('[data-a=listy]'); q('#nlo').value = 'Test <b>'; await klik('[data-a=nowa-lista-okno]'); q('#okno').close(); await cz(60);
  ok('nowa lista', S.user.lists.at(-1).items, ['movie:207']);
  await idz(`#/lista/${S.user.lists.at(-1).id}`); ok('nazwa listy bez wstrzyknięcia', q('h1').textContent, 'Test <b>');
  await klik('[data-a=usun-liste]', 200); ok('lista usunięta', S.user.lists.length, 1);

  // Wyszukiwanie i polecenia
  await idz('#/odkrywaj', 1200);
  const rec = V.ui.rec.tv.map(x => x.id); ok('polecenia bez moich tytułów', rec.filter(i => S.user.shows[i]?.status), []);
  ok('są polecenia', rec.length > 0, true);
  await klik('[data-a=ukryj][data-typ=tv]'); ok('ukryte polecenie', V.ui.rec.tv.length, rec.length - 1); await klik(dymek(0));
  const pole = q('#q'); pole.value = 'kuchnia'; pole.dispatchEvent(new Event('input', { bubbles: true })); await cz(700);
  ok('wyszukiwanie', [...document.querySelectorAll('#odkrywaj strong')].map(x => x.textContent), ['Kuchnia pod chmurką']);
  await klik('#odkrywaj [data-a=obserwuj]', 400); ok('obserwuj z wyszukiwania', [S.user.shows[109].status, S.user.shows[109].title], ['planned', 'Kuchnia pod chmurką']);
  pole.value = ''; pole.dispatchEvent(new Event('input', { bubbles: true }));

  // Zapis trwały
  await cz(200); const id = indexedDB.open('moje-seriale'); await new Promise(r => { id.onsuccess = r; });
  const zapisane = await new Promise(r => { const g = id.result.transaction('dane').objectStore('dane').get('user'); g.onsuccess = () => r(g.result); });
  ok('dane zapisane w telefonie', JSON.stringify(zapisane) === JSON.stringify(S.user), true);
  ok('klucz poza biblioteką', JSON.stringify(S.user).includes('tmdbKey'), false);
  return w;
}
