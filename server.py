#!/usr/bin/env python3
"""Live Stage — Local Web & Certified Chord Importer Server (port 18520)."""
import gzip
import html as html_mod
import json
import mimetypes
import os
import re
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB_DIR = os.path.join(ROOT, "web")
HOST = os.environ.get("LIVESTAGE_HOST", "0.0.0.0")
PORT = int(os.environ.get("LIVESTAGE_PORT", "18520"))

CERTIFIED_DOMAINS = (
    "cifraclub.com", "cifraclub.com.br", "lacuerda.net", "acordes.lacuerda.net",
    "tabs.ultimate-guitar.com", "ultimate-guitar.com", "worshiptogether.com",
    "praisecharts.com", "multitracks.com", "e-chords.com", "acordesweb.com", "cifras.com.br",
)


def import_certified_url(url: str, only_certified: bool = True) -> dict:
    url = str(url or "").strip()
    if not url.startswith(("http://", "https://")):
        raise ValueError("Pegá una URL válida que empiece con https://")
    host_dom = (urlparse(url).hostname or "").lower().removeprefix("www.")
    certified = any(host_dom == d or host_dom.endswith("." + d) for d in CERTIFIED_DOMAINS)
    if only_certified and not certified:
        raise ValueError(
            f"Fuente no certificada ({host_dom}). Usá CifraClub, LaCuerda, Ultimate Guitar o WorshipTogether."
        )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
            "Accept-Language": "es-AR,es;q=0.9,pt;q=0.8,en;q=0.7",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw_html = resp.read(2_500_000).decode("utf-8", errors="replace")
    except Exception as exc:
        raise ValueError(f"No se pudo leer esa página directamente ({exc}). Copiá el texto de la cifra y pegalo abajo.")
    if re.search(r"cf-turnstile|g-recaptcha|captcha|Just a moment", raw_html, re.I):
        raise ValueError("Ese sitio pide verificación humana. Abrilo en tu navegador, copiá la cifra y pegala en el editor.")

    rating = None
    rat_m = re.search(r'"ratingValue"\s*:\s*"?([0-9]+(?:\.[0-9]+)?)"?', raw_html)
    if rat_m:
        try:
            rating = float(rat_m.group(1))
        except ValueError:
            rating = None

    def _clean(s: str) -> str:
        return html_mod.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()

    t_m = re.search(r"<h1[^>]*>(.*?)</h1>", raw_html, re.S | re.I)
    a_m = re.search(r"<h2[^>]*class=[\"'][^\"']*t3[^\"']*[\"'][^>]*>(.*?)</h2>", raw_html, re.S | re.I) or re.search(r"<h2[^>]*>(.*?)</h2>", raw_html, re.S | re.I)
    title = _clean(t_m.group(1)) if t_m else ""
    artist = _clean(a_m.group(1)) if a_m else ""
    if not title:
        pt = re.search(r"<title[^>]*>(.*?)</title>", raw_html, re.S | re.I)
        if pt:
            title = _clean(pt.group(1)).split(" - ")[0].strip()

    pres = re.findall(r"<pre[^>]*>(.*?)</pre>", raw_html, re.S | re.I)
    raw_body = ""
    if pres:
        best = max(pres, key=len)
        best = re.sub(r"<br\s*/?>", "\n", best, flags=re.I)
        best = re.sub(r"<[^>]+>", "", best)
        raw_body = html_mod.unescape(best).replace("\r\n", "\n").replace("\r", "\n")
    elif "ultimate-guitar" in host_dom:
        ug_m = re.search(r'class=[\'"][^\'"]*js-store[^\'"]*[\'"][^>]*data-content=[\'"]([^\'"]+)[\'"]', raw_html, re.I)
        if ug_m:
            try:
                ug_data = json.loads(html_mod.unescape(ug_m.group(1)))
                tab_view = ug_data.get("store", {}).get("page", {}).get("data", {}).get("tab_view", {})
                raw_body = tab_view.get("wiki_tab", {}).get("content", "")
                raw_body = re.sub(r"\[/?ch\]", "", raw_body)
                raw_body = re.sub(r"\[/?tab\]", "", raw_body)
                if not title:
                    title = ug_data.get("store", {}).get("page", {}).get("data", {}).get("tab", {}).get("song_name", "")
                if not artist:
                    artist = ug_data.get("store", {}).get("page", {}).get("data", {}).get("tab", {}).get("artist_name", "")
                if not key_txt:
                    key_txt = tab_view.get("meta", {}).get("tonality", "")
            except Exception:
                pass

    if not raw_body:
        raise ValueError("No se encontró un bloque de acordes legible en esa URL. Copiá y pegá el cifrado manualmente.")

    junk_re = re.compile(
        r"^(?:descargar|imprimir|compartir|cifra club|la cuerda|enviad[oa] por|transcripci[oó]n|calificaci[oó]n|www\.|https?://)",
        re.I,
    )
    cleaned = [ln.replace("\t", "    ").rstrip() for ln in raw_body.split("\n") if not junk_re.match(ln.strip())]
    body_txt = re.sub(r"\n{3,}", "\n\n", "\n".join(cleaned)).strip("\n")

    chord_hits = len(re.findall(r"(?:^|[\s|(\[])([A-G][#b]?(?:m|maj|min|dim|aug|sus|add)?[0-9]?(?:/[A-G][#b]?)?)(?=$|[\s|)\]])", body_txt))
    has_sec = bool(re.search(r"^\[[^\]]+\]", body_txt, re.M))
    quality = min(100, (35 if certified else 15) + (35 if chord_hits >= 4 else 15) + (15 if has_sec else 5) + (15 if (rating is None or rating >= 4.0) else 0))

    key_m = re.search(r"cifra_tom[^>]*>.*?<a[^>]*>([^<]+)</a>", raw_html, re.S | re.I)
    key_txt = _clean(key_m.group(1)) if key_m else ""

    return {
        "ok": True,
        "title": title,
        "artist": artist,
        "key": key_txt,
        "body": body_txt,
        "certified": certified,
        "domain": host_dom,
        "rating": rating,
        "qualityScore": quality,
    }


class LiveStageHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send(self, code: int, data: bytes, ctype: str):
        use_gz = "gzip" in (self.headers.get("Accept-Encoding") or "").lower() and len(data) >= 1024
        payload = gzip.compress(data, compresslevel=5) if use_gz else data
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization")
        if use_gz:
            self.send_header("Content-Encoding", "gzip")
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept, Authorization")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _send_json(self, obj: dict, code: int = 200):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def do_GET(self):
        p = urlparse(self.path).path
        if p in ("/", "/index.html"):
            p = "/index.html"
        target = os.path.abspath(os.path.join(WEB_DIR, p.lstrip("/")))
        if not (target == WEB_DIR or target.startswith(WEB_DIR + os.sep)) or not os.path.isfile(target):
            return self._send_json({"error": "Not found"}, 404)
        ctype = mimetypes.guess_type(target)[0] or "application/octet-stream"
        if ctype.startswith(("text/", "application/javascript", "application/json")):
            ctype += "; charset=utf-8"
        with open(target, "rb") as f:
            self._send(200, f.read(), ctype)

    def do_POST(self):
        p = urlparse(self.path).path
        try:
            ln = int(self.headers.get("Content-Length", "0"))
            body = json.loads(self.rfile.read(ln).decode("utf-8")) if ln > 0 else {}
            if p == "/api/import-url":
                res = import_certified_url(body.get("url", ""), bool(body.get("onlyCertified", True)))
                return self._send_json(res)
            return self._send_json({"error": "Unknown route"}, 404)
        except Exception as e:
            return self._send_json({"error": str(e)}, 400)


if __name__ == "__main__":
    print(f"Live Stage corriendo en http://127.0.0.1:{PORT}")
    ThreadingHTTPServer((HOST, PORT), LiveStageHandler).serve_forever()
