#!/usr/bin/env python3
"""Org-watch: find newly released models on hf-mirror AND ModelScope (by curated
org list, newer than SINCE) that are not yet in our catalog.

Default: print candidates for human review. --apply: append the passing
candidates into categories/text-gen/data/manifest.json (family via families.py,
date from repo createdAt; config/figure/stats get picked up by the later chain
steps). Org allow-list + SKIP regexes + --min-likes are the quality gate;
review the printed ADD lines in the job log.

Run: python3 -I tooling/discover_new.py [--apply] [--min-likes 20] [--since 2026-10-01]
"""
import argparse
import json
import pathlib
import re
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import families  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
SINCE = '2026-10-01'

ORGS = [
 'Qwen', 'deepseek-ai', 'inclusionAI', 'moonshotai', 'zai-org', 'MiniMax', 'MiniMaxIO',
 'MiniMaxAI',
 'meituan-longcat', 'Tencent-Hunyuan', 'XiaomiMiMo', 'openbmb', 'google',
 'mistralai', 'nvidia', 'openai', 'stepfun-ai', 'baidu', 'AmazonScience',
 'ThinkingMachines', 'liquid-ai', 'nanbeige', 'allenai', 'CohereLabs',
 'meta-llama', 'salute-dev', 'ZhipuAI', 'Xiaomi', 'ERNIE', 'OpenCSG',
]
SKIP = re.compile(r'gguf|awq|gptq|fp8|int4|int8|mlx|mxfp4|nvfp4|dspark|-demo|eagle|lora'
                  r'|merged|retry|abliterated|exl|bench|draft|tokenizer|probe|singprobe'
                  r'|nemo-guard|embed|rerank|asr|tts|ocr|guard|ubtree|distill'
                  r'|bio|proteina|rfd|robot|dlss|kimodo|soma|timestral|transcribe|realtime'
                  r'|lidstral|video|avatar|image|singvl|lemondecider|invoker|zoomgain|duo-|lbs-'
                  r'|cosmos|dream|audio|speech|lidar|diarization|simulmt|world'
                  r'|bf16|\d+gb|gmr|gnm|glr|molmoweb|solospec|specter'
                  r'|(?:^|[-\d_])vl(?:[-\d_]|$)', re.I)
MULTIMODAL_SKIP = re.compile(r'^minicpm-(v|o)|^glm-4\.[15]v|vision|image', re.I)

# our catalog, normalized for dedup（label/key 都进；manifest 也要查——它是写入目标）
ours = json.load(open(ROOT / 'web' / 'data' / 'models.json'))
try:
    ours += json.loads((ROOT / 'categories' / 'text-gen' / 'data' / 'manifest.json').read_text())
except Exception:
    pass
def norm(s):
    s = re.sub(r'\s*\([^)]*\)\s*', ' ', s or '')
    return re.sub(r'[^a-z0-9]', '', s.lower())
# 尺寸/精度/展示 token 抹掉后再比：治「同一模型、命名不一致」
# （NVIDIA-/Tencent 前缀、括号里的 (30B-A3B)、-it/-preview 后缀等）
_STRIP = re.compile(r'a?\d+(?:\.\d+)?[bke](?![a-z])|it|instruct|chat|base'
                    r'|preview|labs|nvidia|tencent|version|retrieval', re.I)
def strip_sizes(n):
    return _STRIP.sub('', n)
have = []  # (norm 串, 人类可读 label)
for r in ours:
    for f in ('label', 'key'):
        n = norm(r.get(f, ''))
        if n:
            have.append((n, r.get('label') or r.get('key')))
have_norms = {n for n, _ in have}


def dupe(name):
    """已有同模型不同命名 → 返回旧 label；否则 None。
    规则：norm 互含（原有） + 抹尺寸后互含 + 相似度>=0.85（Pulse vs Flash 0.79 不误伤）。"""
    import difflib
    n = norm(name)
    s = strip_sizes(n)
    for h, lab in have:
        if len(n) > 4 and len(h) > 4 and (n in h or h in n):
            return lab
        hs = strip_sizes(h)
        if len(s) > 6 and len(hs) > 6 and (s in hs or hs in s):
            return lab
        if len(s) > 6 and len(hs) > 6 and difflib.SequenceMatcher(None, s, hs).ratio() >= 0.85:
            return lab
    return None


def curl_json(url):
    p = subprocess.run(['curl', '-sL', '--max-time', '30', url],
                       capture_output=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return []


def keyify(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def hf_candidates(seen_names):
    for org in ORGS:
        ms = curl_json(f'https://hf-mirror.com/api/models?author={org}&limit=100')
        if not isinstance(ms, list):
            continue
        for m in ms:
            created = (m.get('createdAt') or '')[:10]
            if created < SINCE:
                continue
            mid = m['id']
            name = mid.split('/', 1)[1]
            if SKIP.search(name) or MULTIMODAL_SKIP.search(name):
                continue
            n = norm(name)
            if any(h == n or n.startswith(h) or h.startswith(n)
                   for h in seen_names if len(n) > 4 and len(h) > 4):
                continue
            seen_names.add(n)
            yield (created, mid, name, m.get('downloads', 0), m.get('likes', 0), 'hf')


def ms_candidates(seen_names):
    # ModelScope openapi：org 名与 HF 多半同名；无结果直接跳过
    for org in ORGS:
        for page in (1, 2):
            d = curl_json(f'https://modelscope.cn/openapi/v1/models'
                          f'?owner={org}&page_size=50&page_number={page}')
            ms = (d.get('data') or {}).get('models') if isinstance(d, dict) else None
            if not ms:
                break
            for m in ms:
                created = (m.get('created_at') or '')[:10]
                if created < SINCE:
                    continue
                mid = m.get('id') or ''
                if '/' not in mid:
                    continue
                name = mid.split('/', 1)[1]
                if SKIP.search(name) or MULTIMODAL_SKIP.search(name):
                    continue
                n = norm(name)
                if any(h == n or n.startswith(h) or h.startswith(n)
                       for h in seen_names if len(n) > 4 and len(h) > 4):
                    continue
                seen_names.add(n)
                yield (created, mid, name, m.get('downloads', 0), m.get('likes', 0), 'modelscope')


def main():
    global SINCE
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true', help='把过关候选写进 manifest（默认只打印）')
    ap.add_argument('--min-likes', type=int, default=20, help='入库热度门槛（默认 20 likes）')
    ap.add_argument('--since', default=SINCE)
    args = ap.parse_args()
    SINCE = args.since

    seen = set()
    rows = list(hf_candidates(seen)) + list(ms_candidates(seen))
    rows.sort(reverse=True)
    dups = {}
    for created, mid, name, dl, lk, src in rows:
        d = dupe(name)
        if d:
            dups[mid] = d
        print(f'{created}  {src:10s} {mid:55s} dl={dl:>9} likes={lk}'
              + (f'  [DUP≈{d}]' if d else ''))
    print('candidates:', len(rows), '| 其中疑似已有:', len(dups))
    if not args.apply:
        return

    mfp = ROOT / 'categories' / 'text-gen' / 'data' / 'manifest.json'
    ents = json.loads(mfp.read_text())
    keys = {e['key'] for e in ents}
    added = 0
    for created, mid, name, dl, lk, src in rows:
        if lk < args.min_likes:
            continue
        if mid in dups:
            print(f'DUP-SKIP {mid}  ≈ 已有「{dups[mid]}」，不重复入库')
            continue
        key = keyify(name)
        if not key or key in keys:
            continue
        fam = families.family(key)
        if fam == 'misc':
            fam = mid.split('/', 1)[0].lower()  # 未收录家族落到 org 名，不挤 misc
        cfg = (f'https://hf-mirror.com/{mid}/resolve/main/config.json' if src == 'hf'
               else f'https://modelscope.cn/models/{mid}/resolve/master/config.json')
        ents.append({'key': key, 'label': name, 'family': fam,
                     'path': f'models/{fam}/{key}', 'figure': None, 'config': cfg,
                     'date': created, 'dateSource': 'hf' if src == 'hf' else 'modelscope'})
        keys.add(key)
        added += 1
        print(f'ADD {src:10s} {fam}/{key}  ({mid}, {created}, likes={lk})')
    mfp.write_text(json.dumps(ents, indent=2, ensure_ascii=False))
    print(f'applied: +{added} -> manifest {len(ents)} entries')


if __name__ == '__main__':
    main()
