"""Lokalny podgląd z wymyślonymi danymi zamiast TMDB. Uruchom: python test/serwer.py [port]"""
import http.server, io, json, re, sys, zipfile
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

R = Path(__file__).resolve().parent.parent
D = date.today()
d = lambda n: (D + timedelta(days=n)).isoformat()

# id: tytuł, oryginał, gatunki, status, [(liczba odcinków, dzień pierwszego, odstęp)], minuty, stacja
TV = {
    101: ("Latarnik z Rozewia", "Latarnik z Rozewia", [18, 9648], "Returning Series", [(8, -760, 7), (8, -390, 7), (8, -24, 7)], 52, "Player"),
    102: ("Cicha woda", "Still Water", [80, 18], "Returning Series", [(10, -500, 0), (10, -12, 0)], 47, "Netflix"),
    103: ("Kosmiczna stacja paliw", "Gas Station Zero", [35, 10765], "Ended", [(12, -2600, 7), (12, -2200, 7), (13, -1900, 7)], 24, "HBO"),
    104: ("Bardzo długi tytuł serialu o rodzinie, która przeprowadziła się na wieś", "A Very Long Title", [35, 10751], "Returning Series", [(6, -300, 7), (6, 5, 7)], 30, "TVN"),
    105: ("Archiwum mgły", "Fog Archive", [9648, 10765], "Returning Series", [(9, -240, 7)], 55, "Apple TV"),
    106: ("Szpital na rozdrożu", "Crossroads", [18], "Returning Series", [(22, -8000 + 365 * i, 7) for i in range(22)], 43, "ABC"),
    107: ("Zimowy sztorm", "Winter Gale", [10759, 18], "Planned", [(6, 40, 7)], 50, "Max"),
    108: ("Dolina wilków", "Wolf Valley", [18, 80], "Canceled", [(8, -900, 7)], 48, "Prime Video"),
    109: ("Kuchnia pod chmurką", "Cloud Kitchen", [10764], "Returning Series", [(10, -100, 7)], 40, "Netflix"),
    110: ("Detektyw Wrona", "Detective Crow", [80, 9648], "Returning Series", [(6, -700, 7), (6, 2, 7)], 60, "BBC"),
    111: ("Serial bez daty", "Undated", [18], "In Production", [], 45, None),
    112: ("Miasto po północy", "Midnight City", [80, 18], "Returning Series", [(8, -200, 7)], 50, "Max"),
    113: ("Oranżeria", "The Conservatory", [18, 9648], "Ended", [(6, -1500, 7), (6, -1100, 7)], 55, "BBC"),
    114: ("Ostatni prom", "Last Ferry", [80], "Returning Series", [(8, -60, 7)], 45, "Netflix"),
}
MOV = {
    201: ("Pociąg do Helsinek", "Train to Helsinki", [53, 18], -400, 118), 202: ("Złodziej parasoli", "Umbrella Thief", [35], -900, 97),
    203: ("Powrót na orbitę", "Back to Orbit", [878, 12], 21, 141), 204: ("Ogród wujka Teodora", "Theo's Garden", [16, 10751], -30, 88),
    205: ("Nieznany termin", "Unknown Date", [18], None, 0), 206: ("Trzy dni w Gdyni", "Trzy dni w Gdyni", [10749, 35], -2000, 104),
    207: ("Podwodne miasto", "Undersea", [878], -10, 126), 208: ("Kot i kurier", "Cat & Courier", [35, 10751], 60, 92),
    209: ("Ostatni świadek", "The Last Witness", [53, 80], -700, 110),
}
# Tytuły widoczne tylko w /discover: różne gatunki i lata, żeby sprawdzić filtry i „Pokaż więcej”.
ZNANE_TV, ZNANE_MOV = list(TV), list(MOV)
for n in range(120):
    lat = -365 * (n % 32) - 20
    TV[1000 + n] = (f"Serial próbny {n}", f"Trial Show {n}", [[80], [35], [18, 80], [10765], [16, 10765], [10764]][n % 6], "Ended", [(6, lat, 7)], 45, ["Netflix", "Max", "ABC"][n // 6 % 3])
    MOV[2000 + n] = (f"Film próbny {n}", f"Trial Movie {n}", [[53], [35], [18, 80], [878], [27]][n % 5], lat, 100)
TV[1500] = ("Piraci", "Black Sails", [18, 10759], "Ended", [(8, (date(2014, 1, 25) - D).days, 7)], 55, "Starz")
TV[1501] = ("Pose", "Pose", [18], "Ended", [(8, (date(2018, 6, 3) - D).days, 7)], 55, "FX")
TV[1502] = ("Oz", "Oz", [18, 80], "Ended", [(8, (date(1998, 7, 12) - D).days, 7)], 55, "HBO")  # rok inny niż na liście
TV[1503] = ("Rome", "Rome", [18], "Ended", [(8, (date(2015, 7, 12) - D).days, 7)], 55, "HBO")  # inny serial o tym samym tytule
# Platformy: numer i kolejność w Polsce. Numery 2 i 1796 to sklep i drugi wpis Netflixa, których filtr ma nie pokazywać.
PLATFORMY = [(8, "Netflix", 1), (1899, "Max", 0), (2, "Apple TV", 2), (1796, "Netflix basic with Ads", 3), (201, "MGM Amazon Channel", 4)] + [(600 + n, f"Platforma {n}", 10 + n) for n in range(12)]
ABO = {"Netflix": 8, "Max": 1899}
def gdzie_film(i):  # co trzeci film jest na Netflixie, co trzeci tylko za dopłatą, reszty nie ma nigdzie
    p = lambda n, nazwa: [{"provider_id": n, "provider_name": nazwa, "logo_path": f"/p{n}.jpg"}]
    return {"PL": [{"flatrate": p(8, "Netflix")}, {"rent": p(2, "Apple TV"), "buy": p(2, "Apple TV")}][i % 3 // 2]} if i % 3 != 1 else {}
SLOWA = {"2343": lambda i: i % 2, "158718": lambda i: i % 9 == 0}
TAGI = ["small town", "<b>noir</b>", "small town"]  # powtórka i znaki HTML
EXT = {"tt0000209": ("movie", 209), "tt0000114": ("tv", 114), "tt0000113": ("tv", 113)}

def sezony(i):
    out = []
    for n, (ile, start, co) in enumerate(TV[i][4], 1):
        out.append({"season_number": n, "name": f"Sezon {n}", "episodes": [
            {"episode_number": e, "name": f"Rozdział {e}" if e % 3 else "Noc, w której zgasły światła", "air_date": d(start + (e - 1) * co),
             "runtime": TV[i][5], "overview": "Opis tego odcinka z bazy." if e % 2 else ""} for e in range(1, ile + 1)]})
    if i == 101:
        out.insert(0, {"season_number": 0, "name": "Specials", "episodes": [{"episode_number": 1, "name": "Za kulisami", "air_date": d(-600), "runtime": 20, "overview": ""}]})
    return out

def tv(i, lang):
    t, o, g, s, _, rt, net = TV[i]
    ses = sezony(i)
    eps = [(x["season_number"], e) for x in ses if x["season_number"] for e in x["episodes"]]
    po = [(n, e) for n, e in eps if e["air_date"] > d(0)]
    przed = [(n, e) for n, e in eps if e["air_date"] <= d(0)]
    zloz = lambda p: {**p[1], "season_number": p[0]} if p else None
    return {"id": i, "name": t, "original_name": o, "overview": "" if i == 105 and lang == "pl-PL" else ("English overview." if lang != "pl-PL" else f"Opis serialu „{t}”. Mieszkańcy niewielkiej miejscowości odkrywają, że nic nie jest takie, jak się wydawało."),
            "genres": [{"id": x, "name": "?"} for x in g], "genre_ids": g, "status": s, "poster_path": None if i == 109 else f"/tv{i}.jpg", "backdrop_path": f"/b{i}.jpg" if i % 2 else None,
            "first_air_date": eps[0][1]["air_date"] if eps else "", "episode_run_time": [], "networks": [{"name": net}] if net else [], "vote_average": 7.4, "vote_count": 300,
            "seasons": [{"season_number": x["season_number"], "episode_count": len(x["episodes"])} for x in ses],
            "next_episode_to_air": zloz(po[0] if po else None), "last_episode_to_air": zloz(przed[-1] if przed else None),
            "watch/providers": {"results": {"PL": {"flatrate": [{"provider_id": ABO[net], "provider_name": net, "logo_path": "/p8.jpg"}]}} if net in ABO else {}}}

def film(i, lang="pl-PL"):
    t, o, g, k, rt = MOV[i]
    r = d(k) if k is not None else ""
    return {"id": i, "title": t, "original_title": o, "overview": f"Opis filmu „{t}”.", "genres": [{"id": x} for x in g], "genre_ids": g, "poster_path": f"/m{i}.jpg", "backdrop_path": f"/b{i}.jpg",
            "release_date": r, "runtime": rt, "vote_average": 6.9, "vote_count": 800,
            "release_dates": {"results": [{"iso_3166_1": "PL", "release_dates": [{"type": 3, "release_date": r + "T00:00:00.000Z"}]}] if i in (203, 201) else []},
            "watch/providers": {"results": gdzie_film(i)}}

def odp(p, q):
    lang = q.get("language", ["en-US"])[0]
    if q.get("api_key", [""])[0] != "test": return 401, {}
    if p == "/configuration": return 200, {}
    if m := re.fullmatch(r"/tv/(\d+)", p):
        i = int(m[1])
        if i not in TV: return 404, {}
        o = tv(i, lang); app = q.get("append_to_response", [""])[0].split(",")
        if len(app) > 20: return 400, {}
        for s in sezony(i):
            if f"season/{s['season_number']}" in app: o[f"season/{s['season_number']}"] = s
        if "keywords" in app: o["keywords"] = {"results": [{"id": n, "name": x} for n, x in enumerate(TAGI, 501)]}
        if "external_ids" in app: o["external_ids"] = {"imdb_id": f"tt0000{i}" if i == 102 else None}
        if i == 102 and lang != "pl-PL": o["overview"] = "Longer English overview. " * 20
        return 200, o
    if m := re.fullmatch(r"/tv/(\d+)/season/(\d+)", p):
        s = next(x for x in sezony(int(m[1])) if x["season_number"] == int(m[2]))
        if lang != "pl-PL": [e.update(overview="English episode overview.") for e in s["episodes"]]
        return 200, s
    if m := re.fullmatch(r"/movie/(\d+)", p):
        i = int(m[1])
        if i not in MOV: return 404, {}
        o = film(i)
        if "keywords" in q.get("append_to_response", [""])[0]: o |= {"keywords": {"keywords": [{"id": 1, "name": "heist"}]}, "external_ids": {"imdb_id": f"tt0000{i}"}}
        return 200, o
    if m := re.fullmatch(r"/tv/(\d+)/keywords", p): return 200, {"results": [{"id": n, "name": x} for n, x in enumerate(TAGI, 501)]}
    if m := re.fullmatch(r"/movie/(\d+)/keywords", p): return 200, {"keywords": [{"id": 1, "name": "heist"}]}
    if m := re.fullmatch(r"/tv/(\d+)/recommendations", p): return 200, {"results": [tv(i, lang) for i in ZNANE_TV if i != int(m[1]) and (i + int(m[1])) % 2]}
    if m := re.fullmatch(r"/movie/(\d+)/recommendations", p): return 200, {"results": [film(i) for i in ZNANE_MOV if i != int(m[1])]}
    if m := re.fullmatch(r"/watch/providers/(tv|movie)", p):
        return 200, {"results": [{"provider_id": n, "provider_name": x, "logo_path": f"/p{n}.jpg", "display_priority": 99, "display_priorities": {"PL": k, "US": 50}} for n, x, k in PLATFORMY] if q.get("watch_region") == ["PL"] else []}
    if m := re.fullmatch(r"/(tv|movie)/(\d+)/watch/providers", p):
        i = int(m[2])
        if i not in (TV if m[1] == "tv" else MOV): return 404, {}
        return 200, (tv(i, lang) if m[1] == "tv" else film(i))["watch/providers"]
    if p == "/search/multi":
        s = q["query"][0].lower()
        return 200, {"results": [{**tv(i, lang), "media_type": "tv"} for i in ZNANE_TV if s in (TV[i][0] + TV[i][1]).lower()] + [{**film(i), "media_type": "movie"} for i in ZNANE_MOV if s in (MOV[i][0] + MOV[i][1]).lower()] + [{"media_type": "person", "id": 1, "name": s}]}
    if p == "/search/movie":
        s, r = q["query"][0].lower(), q.get("primary_release_year", [""])[0]
        en, dorosli = lang != "pl-PL", q.get("include_adult") == ["true"]
        return 200, {"results": [{**film(i), **({"title": MOV[i][1]} if en else {"original_title": "?"})} for i in MOV if (i != 208 or dorosli) and s in (MOV[i][0] + MOV[i][1]).lower() and film(i)["release_date"].startswith(r)]}
    if p == "/search/tv":
        s, r = q["query"][0].lower(), q.get("first_air_date_year", [""])[0]
        return 200, {"results": [tv(i, lang) for i in TV if s in TV[i][1].lower() and sezony(i) and sezony(i)[0]["episodes"][0]["air_date"].startswith(r)]}
    if p.startswith("/discover/") and "with_keywords" in q and "vote_count.gte" not in q:  # ekran tagu; „small town” ma dwa numery
        jest = q["with_keywords"] == ["501|503"] and q.get("page") == ["1"]
        if "page" not in q: return 200, {"results": [], "total_results": 40 if q["with_keywords"] == ["501|503"] else 0}  # sama liczba tytułów
        return 200, {"results": [] if not jest else [tv(i, lang) for i in (102, 114, 113)] if p.endswith("tv") else [film(208)]}
    if p.startswith("/discover/") and "vote_count.gte" in q:
        typ, jeden = p[10:], lambda k, x=None: q.get(k, [x])[0]
        data = "first_air_date" if typ == "tv" else "release_date"
        od, do = (jeden(("first_air_date" if typ == "tv" else "primary_release_date") + k, z) for k, z in ((".gte", "0"), (".lte", "9")))
        g, sl, bez, n = jeden("with_genres"), jeden("with_keywords"), jeden("without_genres"), int(jeden("page", "1"))
        w = [tv(i, lang) if typ == "tv" else film(i) for i in (TV if typ == "tv" else MOV) if i >= 1000]
        w = [x for x in w if od <= x[data] <= do and (not g or set(map(int, g.split("|"))) & set(x["genre_ids"])) and not (bez and int(bez) in x["genre_ids"])
             and (not sl or any(SLOWA[k](x["id"]) for k in sl.split("|") if k in SLOWA))]
        if (rodzaj := jeden("with_watch_monetization_types")) and jeden("watch_region") == "PL":
            numery = set(map(int, filter(None, jeden("with_watch_providers", "").split("|"))))
            pasuje = lambda x: any(not numery or s["provider_id"] in numery for r in rodzaj.split("|") for s in x["watch/providers"]["results"].get("PL", {}).get(r, []))
            w = [x for x in w if pasuje(x)]
        return 200, {"results": w[(n - 1) * 20:n * 20]}
    if p == "/discover/movie": return 200, {"results": [film(203), film(208)]}
    if p == "/discover/tv": return 200, {"results": [tv(107, lang)]}
    if p == "/trending/tv/week": return 200, {"results": [tv(i, lang) for i in (112, 114, 102, 113)]}
    if p == "/trending/movie/week": return 200, {"results": [film(i) for i in (207, 204, 201)]}
    if m := re.fullmatch(r"/find/(.+)", p):
        t = EXT.get(m[1], ("", 0)); return 200, {"tv_results": [tv(t[1], lang)] if t[0] == "tv" else [], "movie_results": [film(t[1])] if t[0] == "movie" else []}
    return 404, {}

def trakt_zip():
    show = lambda i, **k: {"title": TV[i][1], "year": 2020, "ids": {"trakt": i * 10, "slug": f"s{i}", "tmdb": i, **k}}
    mov = lambda i: {"title": MOV[i][1], "year": 2021, "ids": {"trakt": i * 10, "slug": f"m{i}", "tmdb": i}}
    ts = lambda n: d(n) + "T20:15:00.000Z"
    ogl = lambda i, zakres, n: {"plays": 9, "last_watched_at": ts(n), "show": show(i), "seasons": [{"number": s, "episodes": [{"number": e, "plays": 1, "last_watched_at": ts(n)} for e in es]} for s, es in zakres.items()]}
    pliki = {
        "watched/watched-shows.json": [
            ogl(101, {1: range(1, 9), 2: range(1, 9), 3: [1, 2]}, -9), ogl(102, {1: range(1, 11)}, -40), ogl(103, {1: range(1, 13), 2: range(1, 13), 3: range(1, 14)}, -1500),
            ogl(105, {1: [1, 2, 4, 5, 6, 7, 8, 9]}, -150), ogl(106, {i: range(1, 23) for i in range(1, 6)}, -900), ogl(110, {1: range(1, 7)}, -600), ogl(108, {1: [1, 2]}, -800), ogl(104, {1: range(1, 7)}, -200)],
        "watched/watched-movies.json": [{"plays": 2, "last_watched_at": ts(-300), "movie": mov(201)}, {"plays": 1, "last_watched_at": ts(-3), "movie": mov(206)}],
        "watched/watched-history-1.json": [{"id": 1, "watched_at": ts(-9), "action": "watch", "type": "episode", "episode": {"season": 3, "number": 2, "ids": {}}, "show": show(101)},
            {"id": 2, "watched_at": ts(-300), "action": "scrobble", "type": "movie", "movie": mov(201)},
            {"id": 3, "watched_at": ts(-500), "action": "watch", "type": "movie", "movie": {"title": "The Last Witness", "year": 2018, "ids": {"trakt": 99, "imdb": "tt0000209"}}},
            {"id": 4, "watched_at": ts(-500), "action": "watch", "type": "movie", "movie": {"title": "Zaginiony film", "year": 1999, "ids": {"trakt": 98}}}],
        "ratings/ratings-shows.json": [{"rated_at": ts(-9), "rating": 9, "type": "show", "show": show(101)}, {"rated_at": ts(-9), "rating": 7, "type": "show", "show": show(103)}, {"rated_at": ts(-9), "rating": 3, "type": "show", "show": show(108)}],
        "ratings/ratings-episodes.json": [{"rated_at": ts(-9), "rating": 10, "type": "episode", "episode": {"season": 1, "number": 1}, "show": show(105)}],
        "lists/lists-watchlist.json": [{"rank": 1, "listed_at": ts(-20), "type": "show", "show": show(107)}, {"rank": 2, "listed_at": ts(-20), "type": "movie", "movie": mov(203)}, {"rank": 3, "listed_at": ts(-20), "type": "show", "show": show(111)}, {"rank": 4, "listed_at": ts(-20), "type": "movie", "movie": mov(204)}, {"rank": 5, "listed_at": ts(-20), "type": "movie", "movie": mov(205)}, {"rank": 6, "listed_at": ts(-20), "type": "show", "show": show(112)}],
        "lists/lists-lists.json": [{"name": "Na święta", "ids": {"trakt": 5501, "slug": "na-swieta"}, "item_count": 2}],
        "lists/lists-list-5501-na-swieta.json": [{"rank": 1, "listed_at": ts(-5), "type": "movie", "movie": mov(202)}, {"rank": 2, "listed_at": ts(-5), "type": "show", "show": show(103)}],
        "hidden/hidden-dropped.json": [{"hidden_at": ts(-5), "type": "show", "show": show(108)}],
        "collection/collection-movies.json": [{"collected_at": ts(-5), "movie": mov(209)}],
        "user/user-profile.json": {"username": "ktos", "ids": {"slug": "ktos"}, "name": "Ktoś"}, "comments.json": [],
    }
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        for n, v in pliki.items(): z.writestr("trakt-backup/" + n, json.dumps(v, ensure_ascii=False))
    return b.getvalue()

BARWY = ["#3b5268", "#6d4a3f", "#4d5b3a", "#5b4168", "#75602f", "#2f6462", "#7a3d4c"]
TYPY = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webmanifest": "application/manifest+json", ".gs": "text/plain"}

class H(http.server.BaseHTTPRequestHandler):
    def wyslij(self, kod, typ, dane):
        self.send_response(kod); self.send_header("Content-Type", typ + "; charset=utf-8"); self.send_header("Cache-Control", "no-store"); self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers(); self.wfile.write(dane)
    def do_GET(self):
        u = urlparse(self.path); p = unquote(u.path)
        if p.startswith("/mock/3"): k, o = odp(p[7:], parse_qs(u.query)); return self.wyslij(k, "application/json", json.dumps(o).encode())
        if p == "/mock/trakt.zip": return self.wyslij(200, "application/zip", trakt_zip())
        if p.startswith("/mock/img/"):
            roz, plik = p[10:].split("/"); n = int(re.sub(r"\D", "", plik)); szer = plik[0] == "b"
            w, h = (16, 9) if szer else (1, 1) if plik[0] == "p" else (2, 3)
            t = "" if szer else (TV if plik.startswith("tv") else MOV).get(n, [""])[0][:14]
            return self.wyslij(200, "image/svg+xml", f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w*50} {h*50}"><rect width="100%" height="100%" fill="{BARWY[n % 7]}"/><circle cx="{w*30}" cy="{h*18}" r="{h*9}" fill="#fff" opacity=".13"/><text x="6" y="{h*50-10}" font-size="11" fill="#fff" font-family="sans-serif">{t}</text></svg>'.encode())
        f = (R / p[1:]) if p.startswith(("/google/", "/test/")) else R / "docs" / (p.lstrip("/") or "index.html")
        f = f.resolve()
        if R not in f.parents or not f.is_file(): return self.wyslij(404, "text/plain", b"404")
        b = f.read_bytes()
        if f.name == "config.js": b = b.replace(b"https://api.themoviedb.org/3", b"/mock/3").replace(b"https://image.tmdb.org/t/p/", b"/mock/img/")
        self.wyslij(200, TYPY.get(f.suffix, "application/octet-stream"), b)
    def log_message(self, f, *a):
        if len(a) > 1 and str(a[1]) not in ("200",): super().log_message(f, *a)

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
http.server.ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
