"""A 4 x 6 pixel colour blur of each poster, so the website has something to show at once.

Only the 24 colours are kept. The posters themselves are never saved: visitors load them from TMDB.
"""
import base64
import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent.parent
OUT = ROOT / "site/data/blur.json"
names = [t["p"] for t in json.loads((ROOT / "site/data/site.json").read_text())["titles"]]
have = json.loads(OUT.read_text()) if OUT.exists() else {}


def blur(name):
    for _ in range(3):
        try:
            raw = urllib.request.urlopen(f"https://image.tmdb.org/t/p/w92/{name}", timeout=20).read()
            return name, base64.b64encode(Image.open(io.BytesIO(raw)).convert("RGB").resize((4, 6), Image.BOX).tobytes()).decode()
        except OSError:
            continue
    raise SystemExit(f"no picture for {name}")


with ThreadPoolExecutor(24) as pool:
    have |= dict(pool.map(blur, [n for n in names if n not in have]))
OUT.write_text(json.dumps({n: have[n] for n in names}, separators=(",", ":")))
print(len(names), "blurs,", OUT.stat().st_size // 1024, "KB")
