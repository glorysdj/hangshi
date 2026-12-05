#!/usr/bin/env python3
"""Attach llm-stats composite Elo scores (general category) to our catalog.

Fetches the compact index (arena-style Elo with 95% CI), matches models to
web/data/models.json by normalized name, and writes web/data/perf.json.
Matching is strict: exact normalized name (incl. size tokens), or size-stripped
name only when the mapping is unique on both sides. Free + reachable in CN:
https://api.llm-stats.com/leaderboard/indexes/compact
Run: python3 -I tooling/fetch_perf.py
"""
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAT = 'general'


def norm(s):
    s = re.sub(r'\s*\([^)]*\)\s*', ' ', s or '')
    return re.sub(r'[^a-z0-9]', '', s.lower())


SIZE_TOK = re.compile(r'(a?\d+(?:\.\d+)?[bt])+')


def de_size(s):
    return SIZE_TOK.sub('', s)


def norm_paren(s):
    return ' '.join(re.findall(r'\(([^)]*)\)', s or '')).lower()


def main():
    out = subprocess.run(['curl', '-sL', '--max-time', '60',
                          'https://api.llm-stats.com/leaderboard/indexes/compact'],
                         capture_output=True)
    idx = json.loads(out.stdout)
    ms = idx[CAT]['models']
    exact = {}
    for m in ms:
        exact.setdefault(norm(m['model_name']), []).append(m)
    base = {}
    for m in ms:
        base.setdefault(de_size(norm(m['model_name'])), []).append(m)

    ours = json.load(open(ROOT / 'web' / 'data' / 'models.json'))
    ours_base = {}
    for r in ours:
        ours_base.setdefault(de_size(norm(r['label'])), []).append(r['key'])

    perf = {}
    for r in ours:
        m = None
        # our sizes live in the label's parentheses; llm-stats writes sizes
        # inline, so first try "name + paren sizes" glued together
        lab = r['label']
        paren = ''.join(SIZE_TOK.findall(norm_paren(lab)))
        for key in (norm(lab) + paren, norm(lab)):
            hits = exact.get(key) or []
            if len(hits) == 1:
                m = hits[0]
                break
        if not m:
            b = ours_base.get(de_size(norm(r['label'])), [])
            bh = base.get(de_size(norm(r['label'])), [])
            if len(b) == 1 and len(bh) == 1:
                m = bh[0]
        if m:
            perf[r['key']] = {'mu': m['mu'], 'lo': m['ci_lower'],
                              'hi': m['ci_upper'], 'games': m['games_played'],
                              'llm': m['model_name'], 'cat': CAT}
    (ROOT / 'web' / 'data' / 'perf.json').write_text(
        json.dumps(perf, ensure_ascii=False, indent=1))
    print(f'matched {len(perf)}/{len(ours)} models with {CAT} Elo')
    print('unmatched sample:',
          [r['label'] for r in ours if r['key'] not in perf][:12])


if __name__ == '__main__':
    main()
