// Gust z tagów TMDB: motywy, które powtarzają się w tym, co oglądam. Sama logika, bez ekranu i sieci.
import { dzis, wciagajace, wciagniecie, wszystkieTytuly, ukryteTytuly, dosycDobry, naAntenie } from './logic.js';

// Tagi, które nie mówią, o czym jest tytuł.
const BEZ_TRESCI = new Set(['aftercreditsstinger', 'duringcreditsstinger', 'woman director', 'based on novel or book',
  'sequel', 'prequel', 'remake', 'reboot', 'spin off', 'miniseries', 'live action remake']);

// Tytuły, o których tagi pytamy TMDB. Waga poniżej zera: porzucone i z „Nie polecaj”.
export function tytulyDoTagow(user, cat, d = dzis()) {
  const lubiane = ['tv', 'movie'].flatMap(typ => wciagajace(user, typ, cat, d).slice(0, 40).map(({ w, waga }) => ({ typ, id: w.id, waga })));
  const nielubiane = wszystkieTytuly(user)
    .map(([typ, w]) => ({ typ, id: w.id, waga: wciagniecie(typ, w, cat.get(`${typ}:${w.id}`), d) })).filter(x => x.waga < 0);
  const ukryte = ukryteTytuly(user).map(({ typ, id }) => ({ typ, id, waga: -0.5 }));
  return [...lubiane, ...nielubiane.slice(0, 15), ...ukryte.slice(0, 15)];
}

// opisane: [{ waga, tagi: [{ nazwa, id }] }]. Tag liczy się, gdy ma go co najmniej dwa lubiane tytuły.
// Ten sam tag bywa w bazie pod kilkoma numerami, więc łączymy je po nazwie.
export function czesteTagi(opisane, ileMax = 30) {
  const g = new Map();
  for (const { waga, tagi } of opisane) for (const { nazwa, id } of tagi) {
    if (BEZ_TRESCI.has(nazwa)) continue;
    const t = g.get(nazwa) ?? { nazwa, numery: new Set(), waga: 0, tytuly: 0 };
    for (const n of String(id).split('|')) t.numery.add(n);
    t.waga += waga;
    if (waga > 0) t.tytuly++;
    g.set(nazwa, t);
  }
  return [...g.values()].filter(t => t.tytuly >= 2 && t.waga > 0)
    .sort((a, b) => b.waga - a.waga || a.nazwa.localeCompare(b.nazwa)).slice(0, ileMax)
    .map(({ nazwa, numery, waga }) => ({ nazwa, waga, id: [...numery].sort((a, b) => a - b).join('|') }));
}

// Tag, który ma pół bazy (np. „murder”), mówi o guście mniej niż rzadszy. ile = liczba tytułów z tagiem w TMDB.
// Stała 500 pilnuje, żeby nie wygrywały tagi, które mają tylko pojedyncze tytuły.
export const gustZTagow = (czeste, ileMax = 10) => czeste.filter(t => t.ile > 0)
  .map(t => ({ ...t, waga: t.waga / Math.sqrt(t.ile + 500) }))
  .sort((a, b) => b.waga - a.waga).slice(0, ileMax);

// listy: [{ nazwa, waga, items }], po jednej na tag; bez: gatunek, którego nie oglądam.
// Wynik: numer tytułu → suma wag jego tagów i najważniejszy z nich.
export function trafieniaTagow(listy, bez = null) {
  const m = new Map();
  for (const { nazwa, waga, items } of listy) for (const x of items) {
    if (!dosycDobry(x) || naAntenie(x) || x.genres.includes(bez)) continue;
    const t = m.get(x.id) ?? { x, suma: 0, naj: 0, tag: '' };
    t.suma += waga;
    if (waga > t.naj) { t.naj = waga; t.tag = nazwa; }
    m.set(x.id, t);
  }
  return m;
}
