// Testy w przeglądarce: otwórz podgląd (test/serwer.py), a w konsoli wpisz:
//   (await import('/test/testy.js')).default()
export default async function testy() {
  const { S, zapiszUstawienia, usunZKatalogu } = await import('/js/store.js');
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
  Object.assign(S.user, { shows: {}, movies: {}, lists: [], hidden: {} }); await zapiszUstawienia({ filtry: undefined });
  await usunZKatalogu(['rec:platformy']);
  await usunZKatalogu([...S.cat.keys()].filter(k => k.startsWith('rec:tag:'))); // listy tagów z poprzedniego przebiegu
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
  await idz('#/film/207', 600); await klik('.akcje [data-a=obserwuj]'); ok('film obserwowany', [S.user.movies[207].status, Boolean(q('.tytulowy .odznaka'))], ['planned', false]);
  await klik('[data-a=film]'); await klik('[data-a=powtorka]'); ok('film dwa razy', [S.user.movies[207].status, S.user.movies[207].plays, Boolean(q('.tytulowy .odznaka'))], ['watched', 2, true]);
  await klik('[data-a=ocena][data-v="2"]'); ok('ocena', S.user.movies[207].rating, 2);
  await klik('[data-a=ocena][data-v="2"]'); ok('ocena zdjęta', S.user.movies[207].rating, null);
  await klik('[data-a=film]'); ok('odznaczony pusty film znika', S.user.movies[207], undefined);

  // „Więcej”: dłuższy opis, tagi i strony w innych serwisach
  const wiecej = () => ({
    opis: q('.wiecej p[lang]')?.textContent.slice(0, 6) ?? null, tagi: [...document.querySelectorAll('.tagi li')].map(x => x.textContent),
    linki: [...document.querySelectorAll('.wiecej .akcje a')].map(a => a.href),
  });
  const guzikWiecej = '[data-a=wiecej-o-tytule]', stronaTmdb = x => `https://www.themoviedb.org/${x}?language=pl-PL`;
  const filmweb = (typ, id) => `https://www.filmweb.pl/search#/?query=${encodeURIComponent(S.cat.get(`${typ}:${id}`).title)}`;
  await idz('#/serial/102'); ok('więcej: najpierw zwinięte', Boolean(q('.wiecej')), false);
  await klik(guzikWiecej, 300);
  ok('więcej o serialu', wiecej(), { opis: 'Longer', tagi: ['small town', '<b>noir</b>'], linki: [stronaTmdb('tv/102'), 'https://www.imdb.com/title/tt0000102/', filmweb('tv', 102)] });

  // Tag otwiera ekran z innymi serialami i filmami
  const naTagu = () => [q('h1').textContent, q('.zakladki [aria-pressed=true]')?.textContent, [...document.querySelectorAll('.siatka a')].map(a => a.getAttribute('href'))];
  await klik('.tagi a', 500); ok('tag: inne seriale, bez tego samego', naTagu(), ['small town', 'Seriale', ['#/serial/114', '#/serial/113']]);
  await klik('.siatka [data-a=obserwuj][data-id="114"]', 400); ok('tag: obserwuj z ekranu tagu', [S.user.shows[114].status, S.user.shows[114].title, naTagu()[2].length], ['planned', 'Ostatni prom', 2]);
  await klik(dymek(0)); ok('tag: cofnięte', S.user.shows[114], undefined);
  await klik('[data-a=zakladka-tagu][data-v=movie]'); ok('tag: filmy', naTagu(), ['small town', 'Filmy', ['#/film/208']]);
  const adresTagu = location.hash; await klik('.siatka a', 600); await idz(adresTagu); ok('tag: powrót z filmu na tę samą zakładkę', naTagu()[1], 'Filmy');
  await idz('#/serial/102'); ok('tag: powrót do rozwiniętego „Więcej”', [location.hash, Boolean(q('.tagi'))], ['#/serial/102', true]);
  await klik('.tagi a', 300); ok('tag: nowe wejście z serialu zaczyna od seriali', naTagu()[1], 'Seriale'); await idz('#/serial/102');
  await klik('.tagi li:nth-child(2) a', 500); ok('tag: bez wyników i bez wstrzyknięcia', [naTagu()[0], q('#ekran > .cicho').textContent], ['<b>noir</b>', 'Nie ma innych seriali z tym tagiem.']);
  await idz('#/serial/102');
  await klik(guzikWiecej); ok('więcej: zwinięte ponownie', [Boolean(q('.wiecej')), q(guzikWiecej).textContent], [false, 'Więcej']);
  await idz('#/serial/101'); await klik(guzikWiecej, 300);
  ok('więcej: krótszy opis i brak IMDb pominięte', [wiecej().opis, wiecej().linki], [null, [stronaTmdb('tv/101'), filmweb('tv', 101)]]);
  await idz('#/film/207'); await klik(guzikWiecej, 300);
  ok('więcej o filmie', wiecej(), { opis: null, tagi: ['heist'], linki: [stronaTmdb('movie/207'), 'https://www.imdb.com/title/tt0000207/', filmweb('movie', 207)] });
  const fetchPrawdziwy = window.fetch; window.fetch = async () => { throw new TypeError(); };
  await idz('#/film/201'); await klik(guzikWiecej, 300);
  ok('więcej bez internetu', [q('.wiecej .cicho')?.textContent, wiecej().linki], ['Brak połączenia z internetem.', [stronaTmdb('movie/201'), filmweb('movie', 201)]]);
  await idz('#/tag/tv/101/9/heist', 400); ok('tag bez internetu', q('.pusto p')?.textContent, 'Brak połączenia z internetem.');
  window.fetch = fetchPrawdziwy; await klik('[data-a=ponow]', 500); ok('tag: ponowna próba', q('#ekran > .cicho')?.textContent, 'Nie ma innych seriali z tym tagiem.');
  await idz('#/film/207');

  // Listy
  await klik('[data-a=listy]'); q('#nlo').value = 'Test <b>'; await klik('[data-a=nowa-lista-okno]'); q('#okno').close(); await cz(60);
  ok('nowa lista', S.user.lists.at(-1).items, ['movie:207']);
  await idz(`#/lista/${S.user.lists.at(-1).id}`); ok('nazwa listy bez wstrzyknięcia', q('h1').textContent, 'Test <b>');
  await klik('[data-a=usun-liste]', 200); ok('lista usunięta', S.user.lists.length, 1);

  // Ukrywanie na liście i odznaka obejrzanego serialu
  const lista = S.user.lists[0], przedtem = lista.items, naLiscie = () => [...document.querySelectorAll('.siatka a')].map(a => a.getAttribute('href').replace(/#\/(serial|film)\//, (_, t) => t[0]));
  const st202 = S.user.movies[202].status; S.user.movies[202].status = null; await zapiszUstawienia({ ukryjNaListach: undefined });
  lista.items = ['tv:103', 'tv:101', 'tv:108', 'movie:201', 'tv:107', 'movie:203', 'movie:202'];
  await idz('#/moje'); await idz(`#/lista/${lista.id}`); ok('lista: wszystko i liczby', [naLiscie(), [...document.querySelectorAll('.zawijane b')].map(b => b.textContent)], [['s103', 's101', 's108', 'f201', 's107', 'f203', 'f202'], ['4', '2']]);
  ok('odznaka na liście', [...document.querySelectorAll('.siatka li')].map(li => Boolean(li.querySelector('.odznaka'))), [true, false, false, true, false, false, false]);
  await klik('[data-k=zaczete]'); ok('ukryte obejrzane i zaczęte', naLiscie(), ['s107', 'f203', 'f202']);
  await klik('[data-k=pozniej]'); ok('ukryte jedne i drugie', naLiscie(), ['f202']);
  await klik('[data-k=zaczete]'); ok('ukryte tylko obserwowane', naLiscie(), ['s103', 's101', 's108', 'f201', 'f202']);
  lista.items = ['tv:107']; await idz('#/moje'); await idz(`#/lista/${lista.id}`); ok('ukrywanie zapamiętane', [naLiscie(), q('#ekran > .cicho').textContent], [[], 'Wszystkie tytuły z tej listy są teraz ukryte.']);
  await klik('[data-k=pozniej]'); ok('wyłączone ukrywanie', [naLiscie(), S.set.ukryjNaListach], [['s107'], { zaczete: false, pozniej: false }]);
  lista.items = przedtem; S.user.movies[202].status = st202;
  const sez = (n, ...dni) => ({ n, eps: dni.map((x, i) => ({ n: i + 1, air: L.plusDni(L.dzis(), x) })) }), wid = (...l) => ({ seen: Object.fromEntries(l.map((x, i) => [i + 1, Object.fromEntries(Array.from({ length: x }, (_, j) => [j + 1, 1]))])) });
  ok('obejrzany w całości', [[wid(2), [sez(1, -9, -8)]], [wid(1), [sez(1, -9, -8)]], [wid(2), [sez(1, -9, -8), sez(2, 5, 12)]], [wid(2, 1), [sez(1, -99, -98), sez(2, -5, 2)]], [wid(), [sez(1, 5)]]].map(([x, seasons]) => L.obejrzanyCaly(x, { seasons, ended: false })), [true, false, true, false, false]);

  // Lista z IMDb: kolumny jak w eksporcie IMDb, przecinki i cudzysłowy w polach, powtórka i nieznany numer
  const csv = '\ufeffPosition,Const,Created,Modified,Description,Title,URL,Title Type,Year\r\n1,tt0000114,2026-01-01,,"Uwaga, z ""cudzysłowem""\ni nową linią o tt0000113","Last, Ferry",https://www.imdb.com/title/tt0000114/,TV Series,2026\r\n'
    + '2,tt0000209,2026-01-01,,,The Last Witness,,Movie,2024\r\n3,tt0000114,2026-01-01,,,Last Ferry,,TV Series,2026\r\n4,tt9999999,2026-01-01,,,"Nieznany, tytuł",,TV Series,2020\r\n';
  const wczytajCsv = async (tekst, nazwa) => { await idz('#/moje'); await idz('#/imdb'); if (nazwa) q('#nazwa-imdb').value = nazwa; const dt = new DataTransfer(); dt.items.add(new File([tekst], 'x.csv')); const i = q('[data-p=imdb]'); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); await cz(700); };
  const status209 = S.user.movies[209].status;
  await wczytajCsv(csv, 'Filmy & <b>seriale');
  const lImdb = () => S.user.lists.find(l => l.name === 'Filmy & <b>seriale');
  ok('lista z IMDb', lImdb().items, ['tv:114', 'movie:209']);
  ok('IMDb: nieznany tytuł', V.ui.imdb.wynik.pominiete, ['Nieznany, tytuł (2020)']);
  ok('IMDb nie zmienia statusów', [S.user.movies[209].status === status209, S.user.shows[114].status, S.user.shows[114].title], [true, null, 'Ostatni prom']);
  await wczytajCsv(csv, 'Filmy & <b>seriale'); ok('IMDb: powtórka nic nie dubluje', [V.ui.imdb.wynik.dodane, V.ui.imdb.wynik.byly, lImdb().items.length], [0, 2, 2]);
  await wczytajCsv('1;tt0000113;Oranżeria', 'Filmy & <b>seriale'); ok('IMDb: inny układ pliku', lImdb().items.at(-1), 'tv:113');
  await wczytajCsv('to nie jest lista', ''); ok('IMDb: zły plik', [q('.blad')?.textContent.includes('nie ma tytułów z IMDb'), S.user.lists.length], [true, 2]);
  await idz(`#/lista/${lImdb().id}`); await klik('[data-a=usun-liste]', 200); delete S.user.shows[114];

  // Wklejone tytuły
  const I = await import('/js/importer.js');
  ok('wiersze z tytułami', I.pozycjeTekst('Spartacus 2010\n\n- Shame (2011) film\nOz (1997–2003) serial\n1900\nBlade Runner 2049\n2012 (2009)\nScary Movie\nspartacus 2010').map(x => [x.tytul, x.rok, x.typ]),
    [['Spartacus', 2010, null], ['Shame', 2011, 'movie'], ['Oz', 1997, 'tv'], ['1900', null, null], ['Blade Runner 2049', null, null], ['2012', 2009, null], ['Scary Movie', null, null]]);
  const rokFilmu = S.cat.get('movie:209').year;
  await idz('#/moje'); await idz('#/imdb'); q('#nazwa-imdb').value = 'Wklejone'; q('#wklejone').value = `Oz 1997 serial\nThe Last Witness (${rokFilmu + 1})\nRome 2005\nNie ma takiego\nCat & Courier`;
  await klik('[data-f=wklejone] button', 1200);
  ok('wklejone: rok bliski, tytuł angielski, dla dorosłych', S.user.lists.find(l => l.name === 'Wklejone')?.items, ['tv:1502', 'movie:209', 'movie:208']);
  ok('wklejone: nieznalezione', V.ui.imdb.wynik.pominiete, ['Rome 2005', 'Nie ma takiego']);

  // Wybór istniejącej listy zamiast wpisywania nazwy
  const wklej = async (lista, nazwa, tekst) => {
    await idz('#/moje'); await idz('#/imdb'); const w = q('#lista-imdb'); w.value = lista; w.dispatchEvent(new Event('change', { bubbles: true }));
    const ukryte = !q('#nazwa-imdb').checkVisibility(); q('#nazwa-imdb').value = nazwa; q('#wklejone').value = tekst; await klik('[data-f=wklejone] button', 1000); return ukryte;
  };
  const lWkl = S.user.lists.find(l => l.name === 'Wklejone'), ileList = S.user.lists.length;
  await idz('#/moje'); await idz('#/imdb');
  ok('wybór listy: wszystkie listy i nowa', [[...q('#lista-imdb').options].map(o => o.value), q('#lista-imdb').value], [['', ...S.user.lists.map(l => l.id)], '']);
  ok('wybór listy: pole nazwy znika', await wklej(lWkl.id, 'Literówka', 'Black Sails 2014'), true);
  ok('wybór listy: dodane do wybranej', [lWkl.items.at(-1), V.ui.imdb.wynik.nazwa, S.user.lists.length], ['tv:1500', 'Wklejone', ileList]);
  ok('nowa lista: pole nazwy widać', await wklej('', ' wklejone ', 'Pose 2018'), false);
  ok('nowa lista: ta sama nazwa inną wielkością liter', [lWkl.items.at(-1), S.user.lists.length], ['tv:1501', ileList]);
  await wklej('', 'Całkiem nowa', 'Pose 2018'); ok('nowa lista: powstaje', S.user.lists.at(-1).name, 'Całkiem nowa');
  await klik('.wynik .akcje a', 200); await klik('[data-a=usun-liste]', 200);
  await idz(`#/lista/${lWkl.id}`); await klik('[data-a=usun-liste]', 200); for (const n of [1500, 1501, 1502]) delete S.user.shows[n];

  // Wyszukiwanie i polecenia
  await idz('#/odkrywaj', 1200); for (let i = 0; i < 50 && V.ui.recTrwa; i++) await cz(100); // stałe sekcje wczytują się na końcu
  const rec = V.ui.rec.tv.map(x => x.id); ok('polecenia bez moich tytułów', rec.filter(i => S.user.shows[i]?.status), []);
  ok('są polecenia', rec.length > 0, true);
  ok('polecenia znają moje tagi', [V.ui.rec.tv.find(x => x.id === 114)?.tag, V.ui.rec.movie.find(x => x.id === 208)?.tag], ['small town', 'small town']);
  const naj = V.ui.rec.tv[0], { bo, tag } = naj, ponownie = async zmiana => { Object.assign(naj, zmiana); await idz('#/'); await idz('#/odkrywaj', 300); };
  await ponownie({ bo: '', tag: 'small <b>town</b>' }); ok('powód: tag, gdy nie ma podobnych', q('[data-rzad=tv] small').textContent, `${naj.year}, tag: small <b>town</b>`);
  await ponownie({ bo, tag });
  const kafle = k => [...document.querySelectorAll(`[data-rzad="${k}"] a`)].map(a => a.getAttribute('href').split('/').pop());
  ok('stałe sekcje', ['fantasy', 'lgbt', 'nagosc'].map(k => kafle(k).length > 0), [true, true, true]);
  ok('sekcja z listy tytułów', [kafle('nagosc').sort(), kafle('lgbt').includes('1501')], [['1500', '1502'], true]);
  ok('odznaka w Odkrywaj', [113, 102].map(i => Boolean(q(`[data-rzad="pop-tv"] a[href="#/serial/${i}"] .odznaka`))), [true, false]);
  ok('najwyżej 30 na raz', kafle('tv').length, 30);
  await klik('[data-a=wiecej][data-k=tv]'); ok('pokaż więcej', kafle('tv').length > 30, true);
  const rzad = q('[data-rzad=tv]'); rzad.scrollLeft = 400; await cz(300); const x0 = rzad.scrollLeft;
  const pierwszy = kafle('tv')[0];
  await klik('[data-a=ukryj][data-typ=tv]');
  ok('ukryte polecenie', [kafle('tv').includes(pierwszy), S.user.hidden[`tv:${pierwszy}`].genres.length > 0], [false, true]);
  ok('rząd nie wraca na początek', Math.abs(q('[data-rzad=tv]').scrollLeft - x0) < 140 && x0 > 0, true);
  await klik(dymek(0)); ok('cofnięte ukrycie', [kafle('tv')[0], S.user.hidden], [pierwszy, {}]);
  S.user.hidden['tv:114'] = 1; S.user.updatedAt++; await idz('#/'); await idz('#/odkrywaj', 1200);
  ok('stare ukrycie dostaje gatunek', S.user.hidden['tv:114'].genres, [80]); S.user.hidden = {};

  // Filtry
  const filtr = async (k, v) => klik(`[data-a=filtr][data-k=${k}][data-v="${v}"]`, 1300);
  const zRzedu = k => kafle(k).map(id => V.ui.rec[k].find(x => String(x.id) === id));
  await filtr('lata', 'od2025'); ok('filtr lat', [zRzedu('tv').length > 0, zRzedu('tv').every(x => x.year >= 2025), zRzedu('movie').every(x => x.year >= 2025)], [true, true, true]);
  await filtr('lata', '2021'); ok('dwa okresy naraz', zRzedu('tv').every(x => x.year >= 2021) && zRzedu('tv').some(x => x.year < 2025), true);
  await filtr('gat', 35); ok('filtr gatunku', [zRzedu('tv').length > 0, zRzedu('tv').every(x => x.genres.includes(35)), zRzedu('movie').every(x => x.genres.includes(35))], [true, true, true]);
  await filtr('gat', 35); await filtr('gat', 27); ok('horror tylko w filmach', [kafle('tv').length, kafle('movie').length > 0, q('#odkrywaj').textContent.includes('seriale nie mają gatunku: Horror')], [0, true, true]);
  ok('filtry zapamiętane', S.set.filtry, { gat: [27], lata: ['od2025', '2021'], plat: [] });
  await klik('[data-a=wyczysc-filtry]', 1300); ok('wyczyszczone filtry', [S.set.filtry, kafle('tv').length], [{ gat: [], lata: [], plat: [] }, 30]);

  // Filtr platform w „Odkrywaj”
  const poFiltrze = async (k, v) => { await filtr(k, v); for (let i = 0; i < 80 && V.ui.recTrwa; i++) await cz(100); };
  const plyty = () => [...document.querySelectorAll('[data-k=plat]')].map(b => b.textContent);
  ok('platformy do wyboru', [plyty().slice(0, 2), plyty().length, plyty().at(-1), plyty().includes('Apple TV')], [['Max', 'Netflix'], 11, 'Za dopłatą', false]);
  await klik('[data-a=wszystkie-platformy]'); ok('wszystkie platformy', [plyty().length, plyty().includes('MGM Amazon Channel'), q('[data-a=wszystkie-platformy]')], [16, true, null]);
  const gdzie = async (typ, id) => L.skrotDostepnosci(Object.entries((await (await fetch(`/mock/3/${typ}/${id}/watch/providers?api_key=test`)).json()).results.PL ?? {}).reduce((o, [k, l]) => ({ ...o, [{ flatrate: 'abo', rent: 'wyp', buy: 'kup' }[k]]: l.map(x => ({ id: x.provider_id })) }), {}));
  const zgodne = async wybrane => {
    const l = [...document.querySelectorAll('#odkrywaj [data-rzad] a')].map(a => a.getAttribute('href').split('/').slice(1));
    return l.length > 0 && (await Promise.all(l.map(async ([t, id]) => L.naPlatformach(await gdzie(t === 'serial' ? 'tv' : 'movie', id), wybrane)))).every(Boolean);
  };
  await poFiltrze('plat', 8); ok('tylko Netflix', [await zgodne([8]), kafle('tv').length > 0, kafle('movie').length > 0, kafle('pop-tv').includes('102'), kafle('pop-tv').includes('112'), kafle('zap-film').length], [true, true, true, true, false, 0]);
  ok('platforma w podsumowaniu', q('.filtry summary b').textContent, 'Netflix');
  ok('polecenia spoza listy popularnych też są sprawdzane', V.ui.rec.tv.some(x => x.bo && V.ui.naPlat.has(`tv:${x.id}`)), true);
  await poFiltrze('gat', 35); ok('platforma i gatunek razem', [await zgodne([8]), zRzedu('tv').length > 0, zRzedu('tv').every(x => x.genres.includes(35))], [true, true, true]); await poFiltrze('gat', 35);
  await poFiltrze('plat', 'doplata'); const zDoplata = kafle('movie').length; ok('Netflix lub za dopłatą', [await zgodne([8, 'doplata']), S.set.filtry.plat], [true, [8, 'doplata']]);
  await poFiltrze('plat', 8); ok('tylko za dopłatą', [await zgodne(['doplata']), kafle('movie').length > 0, kafle('tv').length, zDoplata > 0], [true, true, 0, true]);
  await poFiltrze('plat', 605); ok('platforma bez tytułów', [document.querySelectorAll('#odkrywaj [data-rzad=tv] a').length, S.set.filtry.plat], [0, ['doplata', 605]]);
  const prawdziwyFetch = window.fetch; window.fetch = () => Promise.reject(new TypeError('offline')); await usunZKatalogu([...S.cat.keys()].filter(k => /^rec:(gdzie|odkryj)/.test(k)));
  await poFiltrze('plat', 606); ok('brak internetu to nie „nic nie pasuje”', q('#odkrywaj').textContent.includes('Brak połączenia z internetem.'), true); window.fetch = prawdziwyFetch;
  await klik('[data-a=wyczysc-filtry]', 1300); ok('po wyczyszczeniu wraca wszystko', [S.set.filtry.plat, kafle('tv').length], [[], 30]);

  // Filtr platform w „Moje”
  V.ui.moje.plat = []; await idz('#/moje'); await klik('[data-a=zakladka][data-k=tv]'); await klik('[data-a=grupa][data-k=wszystkie]');
  const moje = () => [...document.querySelectorAll('#lista-moje a')].map(a => Number(a.getAttribute('href').split('/').pop())).sort(), wszystkieMoje = moje();
  const poId = (z, f) => Object.values(z).filter(f).map(x => x.id).sort(), jestNa = (typ, x, wyb) => L.naPlatformach(L.skrotDostepnosci(S.cat.get(`${typ}:${x.id}`)?.prov), wyb);
  await klik('[data-a=platforma][data-v="8"]'); ok('moje seriale na Netflixie', [moje(), moje().length > 0 && moje().length < wszystkieMoje.length, Number(q('[data-a=grupa][data-k=wszystkie] b').textContent)], [poId(S.user.shows, x => x.status && jestNa('tv', x, [8])), true, moje().length]);
  await klik('[data-a=zakladka][data-k=movie]'); await klik('[data-a=platforma][data-v="8"]'); await klik('[data-a=platforma][data-v=doplata]');
  ok('moje filmy za dopłatą', [moje(), moje().length > 0], [poId(S.user.movies, x => x.status === 'watched' && jestNa('movie', x, ['doplata'])), true]);
  await klik('[data-a=platforma][data-v=doplata]'); await klik('[data-a=platforma][data-v="605"]'); ok('nic na platformie', q('#lista-moje').textContent.includes('nic nie jest teraz dostępne'), true);
  await klik('[data-a=wyczysc-platformy]'); await klik('[data-a=zakladka][data-k=tv]'); ok('wyczyszczone platformy', moje(), wszystkieMoje);
  await idz('#/odkrywaj', 600);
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
