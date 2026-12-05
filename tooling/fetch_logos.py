#!/usr/bin/env python3
"""Fetch family logos + brand colors into web/logos/ and write brands.json.

Logos: official org avatars from ModelScope (resources.modelscope.cn, fast in CN);
openai/nvidia (no ModelScope org) fall back to simple-icons SVGs via jsdelivr.
Colors: simple-icons' official fill hex where a matching icon exists,
otherwise neutral gray (we do not guess brand colors).
Run: python3 -I tooling/fetch_logos.py
"""
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'web' / 'logos'

# family slug -> ModelScope repo whose Organization.Avatar is the official logo
MS_REPOS = {
    'qwen': 'Qwen/Qwen3-8B',
    'kimi': 'moonshotai/Kimi-K2-Instruct',
    'deepseek': 'deepseek-ai/DeepSeek-V3',
    'glm': 'ZhipuAI/GLM-4.5',
    'minimax': 'MiniMax/MiniMax-M2',
    'ant': 'inclusionAI/Ling-2.5-1T',
    'tencent': 'Tencent-Hunyuan/Hunyuan-A13B-Instruct',
    'llama': 'LLM-Research/Meta-Llama-3.1-8B-Instruct',
    'mistral': 'mistralai/Ministral-8B-Instruct-2410',
    'gemma': 'google/gemma-3-4b-it',
    'xiaomi': 'XiaomiMiMo/MiMo-7B-RL',
    'liquid': 'LiquidAI/LFM2-8B-A1B',
    'cohere': 'CohereLabs/c4ai-command-r-plus',
    'nanbeige': 'Nanbeige/Nanbeige4.1-3B',
}
# families without a ModelScope org: simple-icons SVG logo (slug)
SI_ICON = {'openai': 'openai', 'nvidia': 'nvidia'}
# brand color source: simple-icons slug (official fill hex)
SI_COLOR = {
    'qwen': 'qwen', 'kimi': 'moonshotai', 'deepseek': 'deepseek',
    'minimax': 'minimax', 'openai': 'openai', 'mistral': 'mistralai',
    'gemma': 'google', 'nvidia': 'nvidia', 'xiaomi': 'xiaomi', 'llama': 'meta',
}
GRAY = '#8a8a8a'  # families with no verified brand color


def fetch(url, timeout=20, retries=3):
    for i in range(retries):
        try:
            return subprocess.run(
                ['curl', '-sL', '--max-time', str(timeout), url],
                check=True, capture_output=True).stdout
        except subprocess.CalledProcessError:
            if i == retries - 1:
                raise


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    brands = {}
    fams = sorted(set(MS_REPOS) | set(SI_ICON))
    for fam in fams:
        entry = {'color': GRAY, 'logo': None}
        # --- logo
        existing = list(OUT.glob(f'{fam}.*'))
        if existing:
            entry['logo'] = existing[0].name
        if not existing:
            try:
                if fam in MS_REPOS:
                    api = json.loads(fetch(
                        f'https://modelscope.cn/api/v1/models/{MS_REPOS[fam]}'))
                    av = (api['Data'].get('Organization') or {}).get('Avatar') \
                        or api['Data'].get('Avatar')
                    if not av:
                        raise RuntimeError('no avatar')
                    ext = ('.webp' if '.webp' in av else '.png' if '.png' in av
                           else '.jpg')
                    data = fetch(av)
                else:
                    ext = '.svg'
                    data = fetch('https://cdn.jsdelivr.net/npm/simple-icons@latest'
                                 f'/icons/{SI_ICON[fam]}.svg')
                (OUT / f'{fam}{ext}').write_bytes(data)
                entry['logo'] = f'{fam}{ext}'
                print('LOGO', fam, ext, len(data))
            except Exception as e:  # noqa: BLE001
                print('LOGO-ERR', fam, repr(e)[:80])
        # --- color from simple-icons official fill
        slug = SI_COLOR.get(fam)
        if slug:
            try:
                svg = fetch('https://cdn.jsdelivr.net/npm/simple-icons@latest'
                            f'/icons/{slug}.svg').decode()
                m = re.search(r'fill="(#([0-9a-fA-F]{6}))"', svg)
                if m:
                    entry['color'] = m.group(1)
            except Exception as e:  # noqa: BLE001
                print('COLOR-ERR', fam, repr(e)[:80])
        brands[fam] = entry
    (OUT / 'brands.json').write_text(json.dumps(brands, indent=2))
    print('wrote brands.json:', len(brands), 'families')


if __name__ == '__main__':
    main()
