// Kopia na Dysku Google przez prywatny skrypt użytkownika (google/kopia.gs).
import { S, zapiszUstawienia, liczbaObejrzanych, podmienBiblioteke } from './store.js';
import { dzis } from './logic.js';

async function wyslij(akcja, dane = {}, { url = S.set.kopiaUrl, klucz = S.set.kopiaKlucz } = {}) {
  let r;
  try {
    // text/plain, bo skrypty Google nie odpowiadają na zapytania wstępne CORS.
    r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ klucz, akcja, ...dane }) });
    if (!r.ok) throw new Error();
    r = await r.json();
  } catch { throw new Error('Skrypt na Dysku nie odpowiada. Sprawdź internet i adres skryptu.'); }
  if (!r.ok) throw Object.assign(new Error(r.blad ?? 'Skrypt zgłosił błąd.'), { kod: r.kod });
  return r;
}

export async function polacz(url, klucz) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) && !['localhost', '127.0.0.1'].includes(location.hostname)) {
    throw new Error('Adres powinien zaczynać się od https://script.google.com/macros/s/ i kończyć na /exec.');
  }
  const stan = await wyslij('stan', {}, { url, klucz });
  await zapiszUstawienia({ kopiaUrl: url, kopiaKlucz: klucz, kopiaKiedy: null, kopiaDane: null, kopiaBlad: null });
  return stan; // { jest, liczba, kiedy }
}

let trwa = false;
export async function kopia({ wymus = false } = {}) {
  if (trwa) return;
  trwa = true;
  const wersja = S.user.updatedAt;
  try {
    await wyslij('zapisz', { biblioteka: S.user, liczba: liczbaObejrzanych(), tmdb: S.set.tmdbKey, email: S.set.email !== false, wymus });
    await zapiszUstawienia({ kopiaKiedy: Date.now(), kopiaDane: wersja, kopiaBlad: null });
  } catch (e) {
    await zapiszUstawienia({ kopiaBlad: e.message });
    throw e;
  } finally { trwa = false; }
}

// Najwyżej raz dziennie i tylko wtedy, gdy coś się zmieniło.
export async function kopiaCodzienna() {
  const u = S.set;
  if (!u.kopiaUrl || !navigator.onLine || !S.user.updatedAt || u.kopiaDane === S.user.updatedAt) return false;
  if (u.kopiaKiedy && dzis(new Date(u.kopiaKiedy)) === dzis()) return false;
  try { await kopia(); return true; } catch { return false; }
}

export async function przywroc() {
  const r = await wyslij('odczytaj');
  await wczytajBiblioteke(r.biblioteka);
  await zapiszUstawienia({ kopiaDane: S.user.updatedAt, ...(r.tmdb && !S.set.tmdbKey ? { tmdbKey: r.tmdb } : {}) });
}

export async function wczytajBiblioteke(b) {
  if (b?.format !== 'moje-seriale' || typeof b.shows !== 'object' || typeof b.movies !== 'object') throw new Error('To nie jest plik kopii tej aplikacji.');
  await podmienBiblioteke(b);
}

export function linkZDanych(kod) {
  const { u, k } = JSON.parse(atob(kod.replace(/-/g, '+').replace(/_/g, '/')));
  return { url: u, klucz: k };
}
