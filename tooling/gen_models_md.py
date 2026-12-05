#!/usr/bin/env python3
"""Regenerate MODELS.md from every category's data/manifest.json."""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent

lines = ['# 模型清单', '',
         '按 category / 家族分组，✓=config.json 已存。由 tooling/gen_models_md.py 生成。', '']
total = 0
for cat_dir in sorted((ROOT / "categories").iterdir()):
    mf = cat_dir / "data" / "manifest.json"
    if not mf.exists():
        continue
    ents = json.loads(mf.read_text())
    total += len(ents)
    lines.append(f'## category: {cat_dir.name}（{len(ents)}）')
    lines.append('')
    lines.append('| 模型 | 家族 | 文件夹 | config |')
    lines.append('|---|---|---|---|')
    fams = {}
    for e in sorted(ents, key=lambda e: (e.get('family', 'misc'), e['label'])):
        fams[e.get('family', 'misc')] = fams.get(e.get('family', 'misc'), 0) + 1
        has = (cat_dir / e['path'] / 'config.json').exists()
        lines.append(f"| {e['label']} | {e.get('family','misc')} | `{e['path']}` | {'✓' if has else '—'} |")
    lines.append('')
    lines.append(f"家族数量：{', '.join(f'{f}×{n}' for f, n in sorted(fams.items(), key=lambda x: -x[1]))}")
    lines.append('')
lines.insert(2, f'总计 {total} 个模型。')
lines.pop(2)
(ROOT / "MODELS.md").write_text('\n'.join(lines))
print('MODELS.md:', total, 'models')
