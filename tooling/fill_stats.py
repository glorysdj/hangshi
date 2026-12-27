#!/usr/bin/env python3
"""Fetch popularity stats (HF downloads/likes or ModelScope Downloads/Stars)
into the manifest, using the repo referenced by each entry's config URL.
Run: python3 -I tooling/fill_stats.py [--workers 4]
"""
import argparse
import concurrent.futures as cf
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAT = ROOT / 'categories' / 'text-gen'
UA = {'User-Agent': 'Mozilla/5.0 (hangshi stats fetcher; personal use)'}


def get_json(url, timeout=20):
    return json.loads(urllib.request.urlopen(
        urllib.request.Request(url, headers=UA), timeout=timeout).read())


def stats_for(entry):
    url = entry.get('config')
    if not url:
        return entry['key'], None
    m = re.match(r'https://(?:hf-mirror\.com|huggingface\.co)/([^/]+/[^/]+)/resolve/', url)
    if m:
        try:
            d = get_json(f'https://huggingface.co/api/models/{m.group(1)}')
            return entry['key'], {'downloads30d': d.get('downloads'),
                                  'likes': d.get('likes'), 'src': 'hf'}
        except Exception as e:  # noqa: BLE001
            return entry['key'], {'error': repr(e), 'src': 'hf'}
    m = re.match(r'https://modelscope\.cn/models/([^/]+/[^/]+)/resolve/', url)
    if m:
        try:
            d = get_json(f'https://modelscope.cn/api/v1/models/{m.group(1)}')['Data']
            return entry['key'], {'downloadsTotal': d.get('Downloads'),
                                  'stars': d.get('Stars'), 'src': 'modelscope'}
        except Exception as e:  # noqa: BLE001
            return entry['key'], {'error': repr(e), 'src': 'modelscope'}
    return entry['key'], None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--workers', type=int, default=10)
    args = ap.parse_args()
    mf = CAT / 'data' / 'manifest.json'
    ents = json.loads(mf.read_text())
    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        for key, st in ex.map(stats_for, ents):
            for e in ents:
                if e['key'] == key:
                    if st and 'error' not in st:
                        e['stats'] = st
                    elif st:
                        print('ERR', key, st)
                    break
    mf.write_text(json.dumps(ents, indent=2, ensure_ascii=False))
    n = sum(1 for e in ents if 'stats' in e)
    print(f'stats filled {n}/{len(ents)}')


if __name__ == '__main__':
    main()
