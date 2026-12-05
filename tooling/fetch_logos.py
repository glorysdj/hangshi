#!/usr/bin/env python3
"""Fetch family logos + brand colors into web/logos/ and write brands.json.

Manifest-driven: for every family in the category manifests, pick one of its
model repos and take the official org avatar from ModelScope. Repos that do
not exist on ModelScope (openai, nvidia, ...) fall back to simple-icons SVGs
via jsdelivr. Rerun whenever families/models change.
Run: python3 -I tooling/fetch_logos.py
"""
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'web' / 'logos'
CATS = ROOT / 'categories'

# families whose repo is not on ModelScope: simple-icons SVG logo (slug)
SI_ICON = {'openai': 'openai', 'nvidia': 'nvidia', 'meta': 'meta',
           'amazon': 'amazon', 'ibm': 'ibm'}
# families whose official avatar came from a community mirror org
ORG_OVERRIDE = {'llama': 'LLM-Research/Meta-Llama-3.1-8B-Instruct',
                'stepfun': 'stepfun-ai/Step-3.5-Flash',
                'gigachat': 'salute-dev/GigaChat4-708B-A41B'}
# no real brand to show (would only get ModelScope default placeholder squares)
BLACKLIST = {'community'}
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


def repos_by_family():
    fam = {}
    for cat in sorted(CATS.iterdir()):
        mf = cat / 'data' / 'manifest.json'
        if not mf.exists():
            continue
        for e in json.loads(mf.read_text()):
            fam.setdefault(e['family'], []).append(e.get('config'))
    return {f: urls for f, urls in fam.items() if f not in ('misc', 'other')}


def modelscope_repo(urls, fam):
    if fam in ORG_OVERRIDE:
        return ORG_OVERRIDE[fam]
    for url in urls:
        if not url:
            continue
        m = re.match(r'https://modelscope\.cn/models/([^/]+/[^/]+)/resolve/', url)
        if m:
            return m.group(1)
    for url in urls:
        m = re.match(r'https://hf-mirror\.com/([^/]+/[^/]+)/resolve/', url or '')
        if m:
            return m.group(1)
    return None


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    fams = repos_by_family()
    brands = {}
    for fam, urls in sorted(fams.items()):
        entry = {'color': GRAY, 'logo': None}
        existing = list(OUT.glob(f'{fam}.*'))
        if existing:
            entry['logo'] = existing[0].name
        elif fam in SI_ICON:
            try:
                data = fetch('https://cdn.jsdelivr.net/npm/simple-icons@latest'
                             f'/icons/{SI_ICON[fam]}.svg')
                (OUT / f'{fam}.svg').write_bytes(data)
                entry['logo'] = f'{fam}.svg'
                print('LOGO', fam, 'svg', len(data))
            except Exception as e:  # noqa: BLE001
                print('LOGO-ERR', fam, repr(e)[:80])
        else:
            repo = modelscope_repo(urls, fam)
            if not repo:
                print('NO-REPO', fam)
            else:
                try:
                    api = json.loads(fetch(
                        f'https://modelscope.cn/api/v1/models/{repo}'))
                    av = (api['Data'].get('Organization') or {}).get('Avatar') \
                        or api['Data'].get('Avatar')
                    if not av:
                        raise RuntimeError('no avatar')
                    ext = ('.webp' if '.webp' in av else '.png' if '.png' in av
                           else '.jpg')
                    (OUT / f'{fam}{ext}').write_bytes(fetch(av))
                    entry['logo'] = f'{fam}{ext}'
                    print('LOGO', fam, ext, repo)
                except Exception as e:  # noqa: BLE001
                    print('LOGO-ERR', fam, repo, repr(e)[:60])
        brands[fam] = entry
    for fam in BLACKLIST:
        brands.pop(fam, None)
    (OUT / 'brands.json').write_text(json.dumps(brands, indent=2))
    print('wrote brands.json:', len(brands), 'families;',
          sum(1 for b in brands.values() if b['logo']), 'with logos')


if __name__ == '__main__':
    main()
