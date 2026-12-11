#!/usr/bin/env python3
"""Org-watch: list models on hf-mirror newer than SINCE that are not yet in
the manifest. Prints candidates for human review (never writes the manifest).
Run: python3 -I tooling/discover_new.py
"""
import json
import pathlib
import re
import subprocess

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
                  r'|lidstral|video|avatar|image|singvl|lemondecider|invoker|zoomgain|duo-|lbs-', re.I)
MULTIMODAL_SKIP = re.compile(r'^minicpm-(v|o)|^glm-4\.[15]v|vision|image', re.I)

# our catalog, normalized for dedup
ours = json.load(open(ROOT / 'web' / 'data' / 'models.json'))
def norm(s):
    s = re.sub(r'\s*\([^)]*\)\s*', ' ', s or '')
    return re.sub(r'[^a-z0-9]', '', s.lower())
have = {norm(r['label']) for r in ours}
have |= {norm(r['key']) for r in ours}


def curl_json(url):
    p = subprocess.run(['curl', '-sL', '--max-time', '30', url],
                       capture_output=True)
    try:
        return json.loads(p.stdout)
    except Exception:
        return []


def main():
    seen = set()
    rows = []
    for org in ORGS:
        if org.lower() in seen:
            continue
        seen.add(org.lower())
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
                   for h in have if len(n) > 4 and len(h) > 4):
                continue
            rows.append((created, mid, m.get('downloads', 0), m.get('likes', 0)))
    for created, mid, dl, lk in sorted(rows, reverse=True):
        print(f'{created}  {mid:55s} dl={dl:>9} likes={lk}')
    print('candidates:', len(rows))


if __name__ == '__main__':
    main()
