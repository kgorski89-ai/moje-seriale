// Zasady poleceń: liczy się oglądanie, oceny tylko trochę, a ich brak wcale.
export default async function testy() {
  const L = await import('/js/logic.js');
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

  ok('80 ze 100 punktów za oglądanie', [Math.round((L.WAGI.podobienstwo + L.WAGI.gatunki) * 100), Math.round(Object.values(L.WAGI).reduce((a, b) => a + b) * 100)], [80, 100]);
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
  ok('pusta biblioteka', [L.ziarna(lib([]), 'tv', cat, 12, D), L.ulozPolecenia(lib([]), cat, [], 'tv')], [[], []]);
  return w;
}
