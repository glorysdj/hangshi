#!/usr/bin/env python3
"""Generate web/data/home.json — the lightweight dataset for the home overview chart.

Aggregates the three module datasets into one slim list (no star history —
that is what made the full load ~2.8MB). One entry per repo/model:
  t     模块带: model | frame | agent
  key   去重标识
  name  展示名
  band  细分类（model=category / frame=repo org 前缀不带, 此处留 module 类）
  date  发布/创建日 YYYY-MM-DD（无日期的条目不进总览）
  hot   热度（model=HF likes，frame/agent=GitHub stars）
  desc  简介（截断 120 字符，可空）
  url   可跳转链接（frame/agent=GitHub；model=站内模块页）
  仅 model：size 参数量 B（totalB，可空）、act MoE 活跃参数 B（activeB，可空）、
  family/fam 家族 slug/显示名、
  color 家族色（glorysdj 2026-12-27：主页总览模型带按谱系图口径染色）、
  cfg 有 config.json（谱系图时间谱同款：缺 config 的圈用虚线描边）

Run after gen_web_data / gen_frames_data / gen_agent_data:
  python3 -I tooling/gen_home_data.py
"""
import datetime
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "web" / "data"

# 与 web/js/lineage.js 的 PALETTE/colorOf 完全一致（含 h*31 hash、#8a8a8a 占位跳过），
# 保证主页总览与谱系图家族色跨页一致。
PALETTE = ["#d94f4f", "#e08214", "#c9a227", "#3f9d5c", "#2fa39a", "#3f7fc1",
           "#6f5fc4", "#c2579b", "#8a6d3b", "#4fae7f", "#b8452e", "#5b6ee1"]


def fam_color(brands, f: str) -> str:
    c = (brands.get(f) or {}).get("color")
    if c and c.lower() != "#8a8a8a":
        return c
    h = 0
    for ch in f:
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return PALETTE[h % len(PALETTE)]


def main() -> None:
    models = json.loads((DATA / "models.json").read_text())
    frames = json.loads((DATA / "frames.json").read_text())
    agents = json.loads((DATA / "agents.json").read_text())
    try:
        brands = json.loads((ROOT / "web" / "logos" / "brands.json").read_text())
    except (OSError, ValueError):
        brands = {}

    items = []
    for m in models:
        if not m.get("date"):
            continue
        fam = m.get("family") or "misc"
        items.append({
            "t": "model",
            "key": m["path"],
            "name": m["label"],
            "band": m["category"],
            "date": m["date"],
            "hot": (m.get("stats") or {}).get("likes"),
            "desc": None,
            "url": None,
            "size": m.get("totalB"),
            "act": m.get("activeB"),
            "family": fam,
            "fam": m.get("familyName") or fam,
            "color": fam_color(brands, fam),
            "cfg": bool(m.get("hasConfig")),
        })
    for src, t in (("frames", "frame"), ("agents", "agent")):
        for r in json.loads((DATA / f"{src}.json").read_text())["repos"]:
            if not r.get("created"):
                continue
            desc = (r.get("desc") or "")[:120] or None
            items.append({
                "t": t,
                "key": r["repo"],
                "name": r["short"],
                "band": t,
                "date": r["created"],
                "hot": r.get("stars"),
                "desc": desc,
                "url": r.get("url"),
            })

    items.sort(key=lambda e: (e["date"], e["t"], e["key"]))
    now = datetime.datetime.now().astimezone()
    out = {
        "generated": now.isoformat(timespec="seconds"),
        "counts": {
            "model": sum(1 for e in items if e["t"] == "model"),
            "frame": sum(1 for e in items if e["t"] == "frame"),
            "agent": sum(1 for e in items if e["t"] == "agent"),
        },
        "items": items,
    }
    (DATA / "home.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    n = len((DATA / "home.json").read_text().encode())
    print(f"home.json: {len(items)} entries "
          f"(model {out['counts']['model']}, frame {out['counts']['frame']}, "
          f"agent {out['counts']['agent']}), {n/1024:.0f} KiB")


if __name__ == "__main__":
    main()
