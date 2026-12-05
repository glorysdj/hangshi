#!/usr/bin/env python3
"""Sample dominant brand colors from the downloaded family logos into
web/logos/brands.json (needs Pillow; run with the venv python:
  /tmp/hs-env/bin/python -I tooling/sample_colors.py
). Families without a raster logo keep the known-hex fallback."""
import json
import pathlib
from collections import Counter

from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
LOGOS = ROOT / 'web' / 'logos'
# widely documented official brand hexes (no raster logo to sample)
KNOWN = {'openai': '#10A37F', 'nvidia': '#76B900', 'xiaomi': '#FF6900',
         'meta': '#0668E1', 'amazon': '#FF9900', 'ibm': '#0f62fe'}


def lum(rgb):
    r, g, b = (c / 255 for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def dominant(path):
    im = Image.open(path).convert('RGBA')
    im.thumbnail((96, 96))
    px = [p for p in im.getdata() if p[3] > 200]
    chroma = [p for p in px if max(p[:3]) - min(p[:3]) > 40]  # skip grays
    if len(chroma) < 0.05 * max(1, len(px)):  # logo is essentially mono
        return None
    pool = chroma
    cnt = Counter((r // 32, g // 32, b // 32) for r, g, b, _ in pool)
    key, _ = max(cnt.items(), key=lambda kv: kv[1])
    bucket = [p[:3] for p in pool if (p[0] // 32, p[1] // 32, p[2] // 32) == key]
    avg = tuple(sum(c) // len(bucket) for c in zip(*bucket))
    if lum(avg) < 0.12:  # too dark to see on dark surface -> lighten
        m = max(avg) or 1
        avg = tuple(min(255, int(c * (160 / m))) for c in avg)
    elif lum(avg) > 0.72:  # too pale to see on light surface -> darken
        s = 0.5 / lum(avg)
        avg = tuple(int(c * s) for c in avg)
    return '#%02x%02x%02x' % avg


def main() -> None:
    brands = json.loads((LOGOS / 'brands.json').read_text())
    for fam, e in brands.items():
        if not e.get('logo'):
            continue
        p = LOGOS / e['logo']
        if p.suffix == '.svg':
            if fam in KNOWN:
                e['color'], e['colorSource'] = KNOWN[fam], 'known'
            continue
        try:
            c = dominant(p)
            if c:
                e['color'], e['colorSource'] = c, 'logo-sample'
            else:
                e['color'] = KNOWN.get(fam, '#8a8a8a')
                e['colorSource'] = 'known' if fam in KNOWN else 'none'
            print(fam, e['color'], e['colorSource'], e['logo'])
        except Exception as ex:  # noqa: BLE001
            print('ERR', fam, repr(ex)[:80])
    (LOGOS / 'brands.json').write_text(json.dumps(brands, indent=2))
    print('updated brands.json')


if __name__ == '__main__':
    main()
