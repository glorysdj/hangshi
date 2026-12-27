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

Run after gen_web_data / gen_frames_data / gen_agent_data:
  python3 -I tooling/gen_home_data.py
"""
import datetime
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "web" / "data"


def main() -> None:
    models = json.loads((DATA / "models.json").read_text())
    frames = json.loads((DATA / "frames.json").read_text())
    agents = json.loads((DATA / "agents.json").read_text())

    items = []
    for m in models:
        if not m.get("date"):
            continue
        items.append({
            "t": "model",
            "key": m["path"],
            "name": m["label"],
            "band": m["category"],
            "date": m["date"],
            "hot": (m.get("stats") or {}).get("likes"),
            "desc": None,
            "url": None,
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
