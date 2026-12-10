#!/usr/bin/env python3
"""本地预览用：把 categories/**/architecture.webp 拷进 web/categories/（与
pages.yml 部署时的产物布局一致）。web/categories/ 已 gitignore，不入库。
线上由 pages.yml 的 "Ship architecture figures" 步骤完成同样的拷贝。
Run: python3 -I tooling/sync_figures.py
"""
import pathlib
import shutil

ROOT = pathlib.Path(__file__).resolve().parent.parent
n = 0
for p in sorted((ROOT / "categories").rglob("architecture.webp")):
    dst = ROOT / "web" / p.relative_to(ROOT)
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(p, dst)
    n += 1
print(f"copied {n} architecture figures into web/categories/")
