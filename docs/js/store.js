// Dane użytkownika w IndexedDB telefonu.
//  dane/user        – biblioteka (to trafia do kopii na Dysku)
//  dane/ustawienia  – klucz TMDB i połączenie z kopią (nigdy nie trafia do pliku kopii)
//  katalog/*        – informacje pobrane z TMDB, zawsze do odtworzenia
const NAZWA = 'moje-seriale';
let dbp;

function db() {
  dbp ??= new Promise((ok, zle) => {
    const r = indexedDB.open(NAZWA, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('dane');
      r.result.createObjectStore('katalog');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => zle(r.error);
  });
  return dbp;
}

async function tx(magazyn, tryb, fn) {
  const d = await db();
  return new Promise((ok, zle) => {
    const t = d.transaction(magazyn, tryb);
    const wynik = fn(t.objectStore(magazyn));
    t.oncomplete = () => ok(wynik?.result);
    t.onerror = t.onabort = () => zle(t.error);
  });
}

const get = (m, k) => tx(m, 'readonly', s => s.get(k));
const put = (m, k, v) => tx(m, 'readwrite', s => s.put(v, k));

export const pustaBiblioteka = () => ({
  format: 'moje-seriale', version: 1, updatedAt: 0,
  shows: {}, movies: {}, lists: [], hidden: {},
});

export const S = { user: pustaBiblioteka(), set: {}, cat: new Map() };

export async function wczytaj() {
  const [user, set] = await Promise.all([get('dane', 'user'), get('dane', 'ustawienia')]);
  if (user) S.user = { ...pustaBiblioteka(), ...user };
  S.set = set ?? {};
  const d = await db();
  await new Promise((ok, zle) => {
    const r = d.transaction('katalog').objectStore('katalog').openCursor();
    r.onsuccess = () => {
      const c = r.result;
      if (!c) return ok();
      S.cat.set(c.key, c.value);
      c.continue();
    };
    r.onerror = () => zle(r.error);
  });
}

// Druga otwarta karta mogła zapisać nowsze dane – wtedy je przejmujemy.
export async function odswiezZDysku() {
  const user = await get('dane', 'user');
  if (user && user.updatedAt > S.user.updatedAt) { S.user = user; return true; }
  return false;
}

export function zapisz({ zmianaUzytkownika = true } = {}) {
  if (zmianaUzytkownika) {
    S.user.updatedAt = Math.max(Date.now(), S.user.updatedAt + 1);
    dispatchEvent(new Event('zmiana-danych'));
  }
  return put('dane', 'user', S.user);
}

export async function podmienBiblioteke(nowa) {
  S.user = { ...pustaBiblioteka(), ...nowa };
  await put('dane', 'user', S.user);
}

export function zapiszUstawienia(zmiany) {
  Object.assign(S.set, zmiany);
  return put('dane', 'ustawienia', S.set);
}

export function zapiszKatalog(klucz, wartosc) {
  S.cat.set(klucz, wartosc);
  return put('katalog', klucz, wartosc);
}

export function usunZKatalogu(klucze) {
  klucze.forEach(k => S.cat.delete(k));
  return tx('katalog', 'readwrite', s => { klucze.forEach(k => s.delete(k)); });
}

export const teraz = () => Math.floor(Date.now() / 1000);

export const zbior = typ => (typ === 'tv' ? S.user.shows : S.user.movies);
export const wpis = (typ, id) => zbior(typ)[id];
export const kat = (typ, id) => S.cat.get(`${typ}:${id}`);

// Zakłada wpis w bibliotece na podstawie danych z katalogu lub wyniku wyszukiwania.
export function zapewnijWpis(typ, id, dane = {}) {
  const z = zbior(typ);
  if (!z[id]) {
    const c = kat(typ, id) ?? {};
    z[id] = {
      id: Number(id), title: dane.title ?? c.title ?? '?', year: dane.year ?? c.year ?? null,
      poster: dane.poster ?? c.poster ?? null, genres: dane.genres ?? c.genres ?? [],
      status: null, rating: null, addedAt: teraz(),
      ...(typ === 'tv' ? { seen: {} } : { release: dane.release ?? c.release ?? null }),
    };
  }
  return z[id];
}

export function liczbaObejrzanych(u = S.user) {
  let n = 0;
  for (const s of Object.values(u.shows)) for (const sez of Object.values(s.seen ?? {})) n += Object.keys(sez).length;
  for (const m of Object.values(u.movies)) if (m.status === 'watched') n++;
  return n;
}
