// Zasady poleceń: liczy się oglądanie, oceny tylko trochę, a ich brak wcale.
export default async function testy() {
  const L = await import('/js/logic.js'), T = await import('/js/tagi.js');
  const w = [], ok = (n, a, b = true) => w.push(`${JSON.stringify(a) === JSON.stringify(b) ? 'OK  ' : 'BŁĄD'} ${n}${JSON.stringify(a) === JSON.stringify(b) ? '' : ` jest ${JSON.stringify(a)}, miało być ${JSON.stringify(b)}`}`);
  const D = '2026-12-28', sek = d => new Date(`${d}T12:00:00`).getTime() / 1000;
  const cat = new Map();
  const serial = (id, title, genres, ile, obejrzane, kiedy, dodatki = {}) => {
    cat.set(`tv:${id}`, { ended: true, runtime: 50, seasons: [{ n: 1, eps: Array.from({ length: ile }, (_, i) => ({ n: i + 1, air: '2020-01-01', rt: 50 })) }] });
    return { id, title, genres, status: 'watching', rating: null, seen: obejrzane ? { 1: Object.fromEntries(Array.from({ length: obejrzane }, (_, i) => [i + 1, sek(kiedy)])) } : {}, ...dodatki };
  };
  const film = (id, title, genres, dodatki = {}) => ({ id, title, genres, status: 'watched', plays: 1, seenAt: sek('2026-06-01'), rating: null, runtime: 120, ...dodatki });
  const lib = (s, f = []) => ({ shows: Object.fromEntries(s.map(x => [x.id, x])), movies: Object.fromEntries(f.map(x => [x.id, x])), lists: [], hidden: {} });
  const KRYM = 80, KOM = 35, REAL = 10764;
  const caly = serial(1, 'Cały kryminał', [KRYM], 40, 40, '2026-11-01'), urwany = serial(2, 'Urwany po 2 odcinkach', [REAL], 30, 2, '2025-01-01'),
    trwa = serial(3, 'W trakcie', [KOM], 20, 5, '2026-12-20'), porzucony = serial(4, 'Porzucony', [REAL], 20, 8, '2026-10-01', { status: 'dropped' }), plan = serial(5, 'Tylko obserwowany', [KOM], 10, 0, D, { status: 'planned' }),
    swiezy = serial(6, 'Zaczęty wczoraj', [KOM], 30, 1, '2026-12-27');
  const u = lib([caly, urwany, trwa, porzucony, plan, swiezy], [film(10, 'Film kryminalny', [KRYM])]);
  const wc = s => L.wciagniecie('tv', s, cat.get(`tv:${s.id}`), D);

  ok('cały serial wciągnął najbardziej', [wc(caly), wc(caly) > wc(trwa), wc(trwa) > wc(swiezy), wc(swiezy) > 0], [1, true, true, true]);
  ok('urwany i porzucony na minusie', [wc(urwany), wc(porzucony), wc(plan)], [-0.25, -0.5, 0]);
  ok('film obejrzany dwa razy liczy się mocniej', [L.wciagniecie('movie', film(1, '', [])), L.wciagniecie('movie', film(1, '', [], { plays: 2 }))], [1, 1.25]);

  const z = (x, typ = 'tv') => L.ziarna(x, typ, cat, 12, D).map(y => y.w.title).sort();
  ok('podobnych szukamy tylko do wciągających', z(u), ['Cały kryminał', 'W trakcie', 'Zaczęty wczoraj']);
  ok('film bez oceny też podpowiada', z(u, 'movie'), ['Film kryminalny']);
  ok('wprost „Nie podoba mi się” nie podpowiada', z(lib([{ ...caly, rating: 1 }, trwa])), ['W trakcie']);
  ok('„Ani dobre, ani złe” dalej podpowiada', z(lib([{ ...caly, rating: 2 }])), ['Cały kryminał']);

  const g = L.gustZOgladania(u, cat, D);
  ok('gatunki z czasu oglądania', [g[KRYM], g[KOM] > 0 && g[KOM] < 1, g[REAL] < 0], [1, true, true]);
  ok('brak ocen = pusty gust z ocen', L.gustZOcen(u), {});
  ok('gatunki seriali i filmów są wspólne', L.dopasowanie({ genres: [10765] }, { 878: 1, 14: 1 }), 1);

  ok('80 ze 100 punktów za oglądanie', [Math.round((L.WAGI.podobienstwo + L.WAGI.tagi + L.WAGI.gatunki) * 100), Math.round(Object.values(L.WAGI).reduce((a, b) => a + b) * 100)], [80, 100]);
  const kand = (id, genres, vote = 7) => ({ typ: 'tv', id, title: `K${id}`, genres, vote, votes: 500 });
  const pary = x => L.ziarna(x, 'tv', cat, 12, D).map(ziarno => ({ ziarno, items: ziarno.w.id === 1 ? [kand(101, [KRYM]), kand(102, [REAL]), kand(103, [KRYM])] : [kand(104, [KOM]), kand(102, [REAL])] }));
  const lista = x => L.ulozPolecenia(x, cat, pary(x), 'tv', 18, D);
  const bez = lista(u); ok('kolejność: ulubiony gatunek przed nielubianym', [bez[0].id, bez.findIndex(x => x.id === 103) < bez.findIndex(x => x.id === 102) || bez.at(-1).id === 102], [101, true]);
  ok('powód polecenia', bez[0].bo, 'Cały kryminał');
  // Skrajne oceny tego samego tytułu przesuwają wynik najwyżej o 0,1 punktu.
  const zOcena = lista(lib([{ ...caly, rating: 4 }, urwany, trwa, porzucony, plan, swiezy], [film(10, 'Film kryminalny', [KRYM])]));
  const roznica = Math.max(...zOcena.map(x => Math.abs(x.pkt - bez.find(y => y.id === x.id).pkt)));
  ok('najwyższa ocena zmienia wynik najwyżej o 10 punktów', roznica > 0 && roznica <= 0.1001);
  ok('tytuły z biblioteki nie wracają', L.ulozPolecenia(u, cat, [{ ziarno: { w: caly, waga: 1 }, items: [kand(3, [KOM]), kand(5, [KOM])] }], 'tv', 18, D), []);

  // „Nie polecaj”
  const z2 = (hidden, inne = {}) => ({ ...lib([caly, trwa, urwany], [film(10, 'Film kryminalny', [KRYM])]), hidden, ...inne });
  const ukr = (n, genres, year = 2020) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`tv:${900 + i}`, { at: i, genres, year }]));
  const lata = x => { for (const w of [...Object.values(x.shows), ...Object.values(x.movies)]) w.year = 2020; return x; };
  const n1 = L.niechec(lata(z2(ukr(6, [REAL]))), cat, D), n2 = L.niechec(lata(z2(ukr(6, [KRYM]))), cat, D);
  ok('odrzucany gatunek, którego nie oglądam', n1[REAL] > 0.5, true);
  ok('odrzucanie ulubionego gatunku szkodzi dużo mniej', n2[KRYM] < n1[REAL] / 1.5, true);
  ok('odrzucane stare lata', L.niechec(lata(z2(ukr(6, [KRYM], 1985))), cat, D)['lata:do1999'] > 0.5, true);
  ok('jedno odrzucenie to mały sygnał', L.niechec(lata(z2(ukr(1, [REAL]))), cat, D)[REAL] <= 0.2, true);
  ok('zapis ze starej wersji nie psuje wyniku', L.niechec(lata(z2({ 'tv:900': 1 })), cat, D), {});
  ok('ukryty, ale dodany do biblioteki, nie liczy się', L.ukryteTytuly(z2({ 'tv:1': { at: 1, genres: [KRYM] }, 'tv:900': 1 })).map(x => x.id), [900]);
  const dwa = [{ ziarno: { w: caly, waga: 1 }, items: [kand(101, [KRYM]), kand(103, [KRYM])] }];
  ok('podobne do odrzuconych spadają', L.ulozPolecenia(u, cat, dwa, 'tv', 18, D, { podobneDoUkrytych: [[kand(101, [KRYM])], [kand(101, [KRYM])]] }).map(x => x.id), [103, 101]);
  ok('ukryte nie wracają także spoza podobnych', L.ulozPolecenia(z2({ 'tv:101': 1 }), cat, [], 'tv', 18, D, { inne: [kand(101, [KRYM]), kand(103, [KRYM])] }).map(x => x.id), [103]);

  // Tagi
  const doTagow = T.tytulyDoTagow(z2({ 'tv:900': { at: 1, genres: [KRYM] } }), cat, D), wagaTagow = id => doTagow.find(x => x.id === id)?.waga;
  ok('tagi: wciągające na plus, urwane i „Nie polecaj” na minus', [wagaTagow(1) > wagaTagow(3), wagaTagow(3) > 0, wagaTagow(2), wagaTagow(900), wagaTagow(10) > 0], [true, true, -0.25, -0.5, true]);
  const tag = (nazwa, id) => ({ nazwa, id: String(id) }), opis = (waga, ...tagi) => ({ waga, tagi });
  const czeste = T.czesteTagi([opis(1, tag('magic', 5), tag('murder', 1), tag('raz', 9), tag('duringcreditsstinger', 7)), opis(1, tag('magic', '3|5'), tag('murder', 1), tag('duringcreditsstinger', 7)),
    opis(0.5, tag('murder', 1), tag('zombie', 8)), opis(0.5, tag('zombie', 8)), opis(-0.5, tag('zombie', 8)), opis(-0.5, tag('zombie', 8))]);
  ok('tagi: co najmniej dwa lubiane tytuły, wspólne numery, bez pustych i nielubianych', czeste, [{ nazwa: 'murder', waga: 2.5, id: '1' }, { nazwa: 'magic', waga: 2, id: '3|5' }]);
  ok('tagi: rzadszy mówi więcej, bez liczby pomijamy', T.gustZTagow([{ ...czeste[0], ile: 9000 }, { ...czeste[1], ile: 1200 }, { nazwa: 'x', waga: 9, id: '4', ile: 0 }]).map(t => t.nazwa), ['magic', 'murder']);
  const lista1 = [{ nazwa: 'magic', waga: 2, items: [kand(103, [KRYM]), kand(105, [KRYM]), kand(106, [KRYM], 5), kand(107, [16]), kand(108, [10767])] }, { nazwa: 'murder', waga: 1, items: [kand(105, [KRYM]), { ...kand(109, [KRYM]), votes: 3 }] }];
  const traf = T.trafieniaTagow(lista1, 16);
  ok('tagi: suma i najważniejszy, bez słabych, animacji i talk-show', [...traf].map(([id, t]) => [id, t.suma, t.tag]), [[103, 2, 'magic'], [105, 3, 'magic']]);
  const zTagami = L.ulozPolecenia(u, cat, dwa, 'tv', 18, D, { inne: [...traf.values()].map(t => t.x), tagi: traf });
  ok('wspólny tag podnosi tytuł i jest powodem', zTagami.map(x => [x.id, x.bo, x.tag]), [[103, 'Cały kryminał', 'magic'], [101, 'Cały kryminał', ''], [105, '', 'magic']]);
  ok('bez tagów liczy się jak dawniej', Math.round(1000 * (L.ulozPolecenia(u, cat, dwa, 'tv', 18, D)[0].pkt - L.WAGI.gatunki - L.WAGI.widzowie / 2)), 550);

  // Wiek i filtry
  const duzo = lib(Array.from({ length: 20 }, (_, i) => ({ ...caly, id: 1, year: 2005 + i })).map((x, i) => { cat.set(`tv:${300 + i}`, cat.get('tv:1')); return { ...x, id: 300 + i }; }));
  const kw = L.karaZaWiek(duzo, 'tv', cat, D);
  ok('kara za wiek rośnie wstecz', [kw(2024), kw(2007), kw(2002), kw(1980), kw(null)], [0, 0, 0.5, 1, 0]);
  ok('mało danych = bez kary za wiek', L.karaZaWiek(u, 'tv', cat, D)(1950), 0);
  ok('okresy bez dziur', [1950, 1999, 2000, 2010, 2011, 2020, 2021, 2024, 2025, 2031, null].map(L.okres), ['do1999', 'do1999', '2000', '2000', '2011', '2011', '2021', '2021', 'od2025', 'od2025', null]);
  const fi = (x, gat, l = []) => L.pasuje(x, { gat, lata: l });
  ok('filtr gatunku i lat', [fi({ genres: [10765], year: 2022 }, [878]), fi({ genres: [KOM], year: 2022 }, [KRYM]), fi({ genres: [KOM], year: 2022 }, [KRYM, KOM], ['2021']), fi({ genres: [KOM], year: 2015 }, [KOM], ['2021', 'od2025']), fi({ genres: [], year: null }, [], ['2021']), fi({ genres: [], year: null }, [])], [true, false, true, false, false, true]);
  const s = (...ids) => ids.map(id => ({ id }));
  ok('skrót dostępności', [{ abo: s(8, 8, 337), wyp: [], kup: [] }, { abo: [], wyp: s(2), kup: [] }, { abo: s(8), wyp: [], kup: s(2) }, null, undefined].map(L.skrotDostepnosci), [[8, 337], ['doplata'], [8, 'doplata'], [], []]);
  ok('filtr platform', [L.naPlatformach([], []), L.naPlatformach([8], [8, 337]), L.naPlatformach([8], [337]), L.naPlatformach(['doplata'], [8]), L.naPlatformach(['doplata'], [8, 'doplata'])], [true, true, false, false, true]);
  const pl = (id, name, waga) => ({ id, name, waga });
  ok('platformy bez sklepów, powtórek i z kanałami na końcu', L.ulozPlatformy([pl(337, 'Disney Plus', 5), pl(8, 'Netflix', 3), pl(8, 'Netflix', 1), pl(1796, 'Netflix basic with Ads', 0), pl(2, 'Apple TV', 0), pl(201, 'MGM Amazon Channel', 0), pl(77, 'Inna with Ads', 9)]).map(p => p.id), [8, 337, 77, 201]);
  ok('gatunki w zapytaniach do TMDB', [L.gatunkiTmdb('tv', [28, 12, KRYM, 27]), L.gatunkiTmdb('movie', [28, KRYM, REAL]), L.gatunkiTmdb('tv', [27])], [[10759, KRYM], [28, KRYM], []]);
  ok('pusta biblioteka', [L.ziarna(lib([]), 'tv', cat, 12, D), L.ulozPolecenia(lib([]), cat, [], 'tv')], [[], []]);
  return w;
}
