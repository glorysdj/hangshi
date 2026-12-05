#!/usr/bin/env python3
"""Build web/data/models.json from category manifests (size parsed, flags set)."""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "data"

FAM_NAME = {
 'qwen':'Qwen','ant':'Ant (Ling/Inkling)','kimi':'Kimi/Moonshot','deepseek':'DeepSeek',
 'glm':'GLM (Zhipu)','minimax':'MiniMax','tencent':'Tencent (Hy/Hunyuan)','llama':'Llama',
 'openai':'OpenAI (GPT-OSS)','mistral':'Mistral','gemma':'Gemma','nvidia':'NVIDIA',
 'xiaomi':'Xiaomi MiMo','liquid':'Liquid AI','cohere':'Cohere','nanbeige':'Nanbeige',
 'ai2':'AI2','meituan':'Meituan LongCat','meta':'Meta','stepfun':'StepFun',
 'sarvam':'Sarvam','amazon':'Amazon','arcee':'Arcee','baidu':'Baidu','community':'Community',
 'fdtn':'FDTN','gigachat':'GigaChat','ibm':'IBM','jetbrains':'JetBrains',
 'reflection':'Reflection','upstage':'Upstage','weibo':'Weibo','misc':'Misc',
}
# Official marketed sizes for models whose gallery/manifest label omits them (B units).
KNOWN_SIZE_B = {
 'lfm2-5-350m': (0.35, None),
 'glm-4-6': (355.0, 32.0), 'glm-4-5': (355.0, 32.0), 'glm-4-5-air': (106.0, 12.0),
 'kimi-k2-instruct': (1000.0, 32.0), 'kimi-k2-base': (1000.0, 32.0),
 'kimi-k2-thinking': (1000.0, 32.0), 'kimi-k2-instruct-0905': (1000.0, 32.0),
 'minimax-text-01': (456.0, 45.9), 'minimax-m2': (230.0, 10.0), 'minimax-m2-1': (230.0, 10.0),
 'deepseek-v3': (671.0, 37.0), 'deepseek-v3-base': (671.0, 37.0), 'deepseek-r1': (671.0, 37.0),
 'deepseek-v2': (236.0, 21.0), 'deepseek-v2-5': (236.0, 21.0),
 'deepseek-v3-1': (671.0, 37.0), 'deepseek-v3-2-exp': (671.0, 37.0),
 'mistral-nemo-base-2407': (12.2, None), 'devstral-small-2505': (24.0, None),
}
# authoritative (total, active) overriding any label-parsed size
OVERRIDE_SIZE_B = {
 'llama-4-scout': (109.0, 17.0), 'llama-4-maverick': (400.0, 17.0),
 'gpt-oss-20b': (20.0, 3.6), 'gpt-oss-120b': (117.0, 5.1),
 'gpt-oss-safeguard-20b': (20.0, 3.6), 'gpt-oss-safeguard-120b': (117.0, 5.1),
 'mixtral-8x7b': (47.0, 13.0), 'mixtral-8x7b-instruct': (47.0, 13.0),
 'mixtral-8x22b': (141.0, 39.0),
}
# size must be a standalone token like "12B" / "1.6T": the trailing \b stops
# the "2 T" in "Mellum2 Thinking" from parsing (T glued into "Thinking")
TOTAL = re.compile(r'(\d+(?:\.\d+)?)\s*([BT])\b')
ACTIVE = re.compile(r'A\s*(\d+(?:\.\d+)?)\s*([BT])\b')
KEY_SIZE = re.compile(r'(\d+(?:\.\d+)?)b\b')


def to_b(num, unit):
    return float(num) * (1000 if unit == 'T' else 1)


EXPERT_KEYS = ('num_routed_experts', 'num_experts', 'n_routed_experts',
               'num_local_experts', 'moe_num_experts')


def cfg_moe(path):
    try:
        c = json.loads(path.read_text())
    except Exception:
        return False
    return any(isinstance(c.get(k), int) and c[k] > 1 for k in EXPERT_KEYS)


def main():
    rows = []
    for cat_dir in sorted((ROOT / 'categories').iterdir()):
        mf = cat_dir / 'data' / 'manifest.json'
        if not mf.exists():
            continue
        for e in json.loads(mf.read_text()):
            label = e['label']
            t = TOTAL.search(label)
            total = to_b(*t.groups()) if t else None
            if total is None:
                k = KEY_SIZE.search(e['key'])
                total = float(k.group(1)) if k else None
            a = ACTIVE.search(label)
            active = to_b(*a.groups()) if a else None
            if active is None:
                k = re.search(r'-a(\d+(?:\.\d+)?)b\b', e['key'])
                active = float(k.group(1)) if k else None
            if total is None and e['key'] in KNOWN_SIZE_B:
                total, known_a = KNOWN_SIZE_B[e['key']]
                if active is None:
                    active = known_a
            if e['key'] in OVERRIDE_SIZE_B:
                total, act2 = OVERRIDE_SIZE_B[e['key']]
                if active is None:
                    active = act2
            d = cat_dir / e['path']
            moe = active is not None and (label.count('A') >= 1 and re.search(r'A\s*\d', label) or '-a' in e['key']
                     or e['key'] in KNOWN_SIZE_B or e['key'] in OVERRIDE_SIZE_B)
            if not moe and cfg_moe(d / 'config.json'):
                moe = True  # config declares experts even if the label omits -A
            rows.append({
                'category': cat_dir.name, 'family': e['family'],
                'familyName': FAM_NAME.get(e['family'], e['family']),
                'key': e['key'], 'label': label, 'path': e['path'],
                'date': e.get('date'), 'dateSource': e.get('dateSource'),
                'stats': e.get('stats'),
                'totalB': total, 'activeB': active, 'moe': bool(moe),
                'hasConfig': (d / 'config.json').exists(),
                'figure': f"{cat_dir.name}/{e['path']}/architecture.webp" if (d / 'architecture.webp').exists() else None,
            })
    # display-only fold: small families become "Other", but any family whose
    # models have a gallery figure keeps its own row (misc ones get a row each)
    from collections import Counter
    cnt = Counter(r['family'] for r in rows)
    hasfig = {}
    for r in rows:
        if r['figure']:
            hasfig[r['family']] = True
    small_of = {id(r): (r['family'] == 'misc' or cnt[r['family']] <= 2)
                for r in rows}
    for r in rows:
        small = small_of[id(r)]
        if not small:
            continue
        if r['family'] == 'misc':
            if r['figure']:  # misc model with a gallery figure: own row
                r['family'] = r['key']
                r['familyName'] = re.sub(r'\s*\([^)]*\)\s*$', '', r['label'])
            else:
                r['family'], r['familyName'] = 'other', 'Other'
        elif not hasfig.get(r['family']):
            r['family'], r['familyName'] = 'other', 'Other'
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'models.json').write_text(json.dumps(rows, ensure_ascii=False))
    print('wrote', len(rows), 'rows;', sum(1 for r in rows if r['totalB'] is None), 'without size')


if __name__ == '__main__':
    main()
