#!/usr/bin/env python3
"""Fill release dates into category manifests.

Gallery entries: parse data-sort-date from the gallery HTML.
Manual entries: curated public release dates (year-month; coarse when unsure).
Run: python3 -I tooling/fill_dates.py [--page page.html]
"""
import argparse
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAT = ROOT / 'categories' / 'text-gen'
GALLERY = 'https://sebastianraschka.com/llm-architecture-gallery/'
CACHE = ROOT / '.cache' / 'gallery.html'
UA = {"User-Agent": "Mozilla/5.0 (hangshi arch-scraper; personal use)"}

# Manual (non-gallery) entries — public release dates, kept coarse where unsure.
MANUAL = {
 'llama-2-7b': '2023-07', 'llama-2-13b': '2023-07', 'llama-2-70b': '2023-07',
 'llama-3-8b': '2024-04', 'llama-3-70b': '2024-04',
 'llama-3.1-8b': '2024-07', 'llama-3.1-70b': '2024-07', 'llama-3.1-405b': '2024-07',
 'llama-3.2-1b': '2024-09', 'llama-3.2-3b': '2024-09', 'llama-3.3-70b': '2024-12',
 'llama-4-scout': '2025-04', 'llama-4-maverick': '2025-04',
 'qwen3-0-6b': '2025-04', 'qwen3-1-7b': '2025-04', 'qwen3-4b': '2025-04',
 'qwen3-8b': '2025-04', 'qwen3-14b': '2025-04', 'qwen3-32b': '2025-04',
 'qwen3-30b-a3b': '2025-04', 'qwen3-235b-a22b': '2025-04', 'qwen3-next-80b-a3b': '2025-09',
 'mistral-7b-v0.1': '2023-06', 'mistral-7b-instruct-v0.2': '2023-12',
 'mistral-7b-instruct-v0.3': '2024-05', 'mixtral-8x7b': '2023-12',
 'mixtral-8x7b-instruct': '2024-05', 'mixtral-8x22b': '2024-04',
 'mistral-nemo-base-2407': '2024-07', 'ministral-8b-instruct-2410': '2024-10',
 'devstral-small-2505': '2025-05', 'mistral-small-3.2-24b': '2025-06',
 'deepseek-v2': '2024-05', 'deepseek-v2-5': '2024-09', 'deepseek-v3': '2024-12',
 'deepseek-v3-base': '2024-12', 'deepseek-r1': '2025-01', 'deepseek-v3-1': '2025-08',
 'deepseek-v3-2-exp': '2025-09',
 'glm-4-9b': '2024-05', 'glm-4-5': '2025-08', 'glm-4-5-air': '2025-08', 'glm-4-6': '2025-09',
 'minimax-text-01': '2025-01', 'minimax-m2': '2025-10', 'minimax-m2-1': '2025-12',
 'moonlight-16b-a3b': '2025-01', 'kimi-k2-base': '2025-07', 'kimi-k2-instruct': '2025-07',
 'kimi-k2-instruct-0905': '2025-09', 'kimi-k2-thinking': '2025-11',
 'kimi-linear-48b-a3b': '2025-10',
 'hunyuan-7b': '2024-04', 'hunyuan-0-5b': '2025-03', 'hunyuan-1-8b': '2025-03',
 'hunyuan-4b': '2025-03',
 'gpt-oss-20b': '2025-08', 'gpt-oss-120b': '2025-08',
 'gpt-oss-safeguard-20b': '2025-10', 'gpt-oss-safeguard-120b': '2025-10',
 'mimo-7b-rl': '2025-09',
}
# generation inheritance: sizes without own date inherit the flagship sibling's date
INHERIT = [('qwen3-5-', 'qwen3-5-397b'), ('minimax-m4', 'minimax-m3'),
           ('glm-5-4', 'glm-5-3-flash')]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--page')
    args = ap.parse_args()
    mf = CAT / 'data' / 'manifest.json'
    ents = json.loads(mf.read_text())
    by_key = {e['key']: e for e in ents}

    page = ''
    if args.page and pathlib.Path(args.page).exists():
        page = pathlib.Path(args.page).read_text()
    elif CACHE.exists():
        page = CACHE.read_text()          # scrape_gallery.py just saved it
    else:
        try:  # bare urllib gets 403 from the CDN: send a UA, and never hard-fail
            req = urllib.request.Request(GALLERY, headers=UA)
            page = urllib.request.urlopen(req, timeout=30).read().decode()
        except Exception as e:
            print(f'WARN gallery page unavailable ({e}); manual/inherit dates only')
    n_gallery = 0
    for m in re.finditer(r'data-sort-key="([^"]+)"[^>]*data-sort-date="([0-9-]{10})"', page):
        key, date = m.group(1), m.group(2)
        if key in by_key:
            by_key[key]['date'] = date
            by_key[key]['dateSource'] = 'gallery'
            n_gallery += 1
    # sibling dates may appear on a separate attribute set; catch bare anchors too
    for m in re.finditer(r'id="card-([a-z0-9.\-]+)"[^>]*?data-sort-date="([0-9-]{10})"'
                         r'|data-sort-date="([0-9-]{10})"[^>]*?id="card-([a-z0-9.\-]+)"', page):
        key = m.group(1) or m.group(4); date = m.group(2) or m.group(3)
        if key in by_key and 'date' not in by_key[key]:
            by_key[key]['date'] = date
            by_key[key]['dateSource'] = 'gallery'
            n_gallery += 1

    n_manual = 0
    for key, date in MANUAL.items():
        if key in by_key and 'date' not in by_key[key]:
            by_key[key]['date'] = date
            by_key[key]['dateSource'] = 'manual-public'
            n_manual += 1
    n_inherit = 0
    for prefix, src in INHERIT:
        src_date = by_key.get(src, {}).get('date')
        if not src_date:
            continue
        for key, e in by_key.items():
            if key.startswith(prefix) and 'date' not in e:
                e['date'] = src_date
                e['dateSource'] = f'inherit:{src}'
                n_inherit += 1
    missing = [e['key'] for e in ents if 'date' not in e]
    mf.write_text(json.dumps(ents, indent=2, ensure_ascii=False))
    print(f'gallery={n_gallery} manual={n_manual} inherit={n_inherit} '
          f'covered={len(ents)-len(missing)}/{len(ents)} missing={missing}')


if __name__ == '__main__':
    main()
