#!/usr/bin/env python3
"""Scrape the Artificial Analysis Intelligence Index into web/data/aa.json.

Source page: https://artificialanalysis.ai/models/releases — the Next.js RSC
payload embeds every release record (slug/name/releaseDate/intelligenceIndex/
contextWindowTokens). The official API (/api/v2/) is paid (401), so we parse
the page. If the page structure changes this script fails loudly (asserts),
never writes partial data.

Rows are joined to our catalog (web/data/models.json) by exact normalized
name/key (plus ALIAS) so the AA chart can reuse family color + totalB
sizing — deliberately no prefix matching (it glued "Step 5" onto
"Step-5-Preview" and "Qwen4 Max" onto "Qwen4 35B-A3B"). Unmatched AA names
are printed (mostly closed models we don't catalog).

Run: python3 -I tooling/fetch_aa.py
"""
import json
import os
import pathlib
import re
import subprocess
import sys
from datetime import datetime, timezone, timedelta

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = 'https://artificialanalysis.ai/models/releases'


def curl(url):
    p = subprocess.run(['curl', '-sL', '--max-time', '60',
                        '-A', 'Mozilla/5.0 (X11; Linux x86_64)', url],
                       capture_output=True)
    if p.returncode != 0 or not p.stdout:
        sys.exit('curl failed: ' + p.stderr.decode(errors='replace')[:200])
    return p.stdout.decode(errors='replace')


def rsc_blob(html):
    chunks = re.findall(r'self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]', html)
    if not chunks:
        sys.exit('no RSC chunks found — page structure changed')
    return ''.join(json.loads(c) for c in chunks)


def match_arr(s, i):
    """s[i] == '[' — return index of the closing ']' (string-aware)."""
    depth = instr = esc = 0
    for j in range(i, len(s)):
        c = s[j]
        if instr:
            if esc:
                esc = False
            elif c == '\\':
                esc = True
            elif c == '"':
                instr = False
        else:
            if c == '"':
                instr = True
            elif c == '[':
                depth += 1
            elif c == ']':
                depth -= 1
                if depth == 0:
                    return j
    sys.exit('unbalanced array — page structure changed')


def norm(s):
    s = re.sub(r'\s*\([^)]*\)\s*', ' ', s or '')
    return re.sub(r'[^a-z0-9]', '', s.lower())

# AA display name -> catalog key, for matches exact norm() can't make.
# Only add when it really is the same model (e.g. date-stamped snapshot names).
ALIAS = {
    'DeepSeek V4.1 Flash 1017': 'deepseek-v4-1-flash',  # 1017 = 同一模型的快照日期
}


def main():
    blob = rsc_blob(curl(URL))
    m = re.search(r'"releases":\[', blob)
    if not m:
        sys.exit('"releases":[ not found — page structure changed')
    st = m.end() - 1
    releases = json.loads(blob[st:match_arr(blob, st) + 1])
    assert len(releases) > 100, f'only {len(releases)} releases — looks wrong'
    scored = [a for a in releases if a.get('intelligenceIndex') is not None]

    cat = json.load(open(ROOT / 'web' / 'data' / 'models.json'))
    idx = {}
    for r in cat:
        for k in (norm(r['label']), norm(r['key'])):
            idx.setdefault(k, r)

    bykey = {r['key']: r for r in cat}
    rows = []
    unmatched = []
    for a in scored:
        n = norm(a['name'])
        hit = idx.get(n) or idx.get(norm(a['slug']))
        if not hit and a['name'] in ALIAS:
            hit = bykey.get(ALIAS[a['name']])
        if not hit:
            unmatched.append(a['name'])
            continue
        ir = a.get('intelligenceRange') or {}
        rows.append({
            'key': hit['key'], 'label': hit['label'], 'family': hit['family'],
            'totalB': hit.get('totalB'), 'activeB': hit.get('activeB'),
            'aaSlug': a['slug'], 'aaName': a['name'],
            'idx': round(a['intelligenceIndex'], 2),
            'idxMin': round(ir['min'], 2) if ir.get('min') is not None else None,
            'ctx': a.get('contextWindowTokens'),
            'date': a.get('releaseDate'),
        })
    rows.sort(key=lambda r: r['date'])
    keys = [r['key'] for r in rows]
    assert len(keys) == len(set(keys)), \
        'duplicate catalog keys: ' + str([k for k in set(keys) if keys.count(k) > 1])

    out = {
        'generated': datetime.now(timezone(timedelta(hours=8))).isoformat(timespec='seconds'),
        'by': 'GitHub Action' if os.environ.get('GITHUB_ACTIONS') else 'Ice Bear',
        'source': URL,
        'count': len(rows),
        'rows': rows,
    }
    (ROOT / 'web' / 'data' / 'aa.json').write_text(
        json.dumps(out, ensure_ascii=False, indent=1) + '\n')
    print(f'scored={len(scored)} matched={len(rows)} unmatched={len(unmatched)}')
    if unmatched:
        print('unmatched:', ', '.join(unmatched))


if __name__ == '__main__':
    main()
