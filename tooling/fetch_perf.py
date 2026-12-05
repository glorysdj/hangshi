#!/usr/bin/env python3
"""Attach llm-stats scores to our catalog -> web/data/perf.json.

Two free sources (reachable in CN):
  * /leaderboard/indexes/compact  arena-style composite Elo per category
    (mu + 95% CI + games played) — kept for CATS below
  * /leaderboard/benchmarks/matrix  raw per-benchmark scores — kept for BENCH
Matching is strict: exact normalized name (label size tokens glued in), or
size-stripped name only when the mapping is unique on both sides.
Run: python3 -I tooling/fetch_perf.py
"""
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
CATS = ['general', 'reasoning', 'math', 'code', 'tool_calling', 'agents']
BENCH = ['gpqa', 'mmlu-pro', 'swe-bench-verified', "humanity's-last-exam"]


def curl(url):
    out = subprocess.run(['curl', '-sL', '--max-time', '90', url],
                         capture_output=True)
    return json.loads(out.stdout)


def norm(s):
    s = re.sub(r'\s*\([^)]*\)\s*', ' ', s or '')
    return re.sub(r'[^a-z0-9]', '', s.lower())


SIZE_TOK = re.compile(r'(a?\d+(?:\.\d+)?[bt])+')


def de_size(s):
    return SIZE_TOK.sub('', s)


def paren_sizes(lab):
    return ''.join(SIZE_TOK.findall(
        ' '.join(re.findall(r'\(([^)]*)\)', lab or '')).lower()))


def matcher(pool, ours):
    exact, base = {}, {}
    for m in pool:
        exact.setdefault(norm(m['model_name']), []).append(m)
        base.setdefault(de_size(norm(m['model_name'])), []).append(m)
    obase = {}
    for r in ours:
        obase.setdefault(de_size(norm(r['label'])), []).append(r['key'])

    def find(label):
        for key in (norm(label) + paren_sizes(label), norm(label)):
            hits = exact.get(key) or []
            if len(hits) == 1:
                return hits[0]
        b = obase.get(de_size(norm(label)), [])
        bh = base.get(de_size(norm(label)), [])
        if len(b) == 1 and len(bh) == 1:
            return bh[0]
        return None
    return find


def main():
    idx = curl('https://api.llm-stats.com/leaderboard/indexes/compact')
    matrix = curl('https://api.llm-stats.com/leaderboard/benchmarks/matrix')
    ours = json.load(open(ROOT / 'web' / 'data' / 'models.json'))

    find = {c: matcher(idx.get(c, {}).get('models', []), ours) for c in CATS}
    mb = {}
    for m in matrix['models']:
        mb.setdefault(norm(m['name']), []).append(m)

    perf = {}
    for r in ours:
        rec = {}
        llm = None
        for c in CATS:
            m = find[c](r['label'])
            if m:
                rec[c] = {'mu': m['mu'], 'lo': m['ci_lower'],
                          'hi': m['ci_upper'], 'games': m['games_played']}
                llm = llm or m['model_name']
        hits = mb.get(norm(llm or r['label']), [])
        if hits and hits[0]['benchmark_scores']:
            sc = hits[0]['benchmark_scores']
            bench = {b: sc[b]['score'] for b in BENCH if b in sc}
            if bench:
                rec['bench'] = bench
                llm = llm or hits[0]['name']
        if rec:
            rec['llm'] = llm
            perf[r['key']] = rec
    (ROOT / 'web' / 'data' / 'perf.json').write_text(
        json.dumps(perf, ensure_ascii=False, indent=1))
    n_c = sum(1 for p in perf.values() if 'general' in p)
    n_b = sum(1 for p in perf.values() if 'bench' in p)
    print(f'matched {len(perf)}/{len(ours)} models; '
          f'general Elo {n_c}, bench scores {n_b}')


if __name__ == '__main__':
    main()
