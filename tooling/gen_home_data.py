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
  dl30 = 近30日下载（stats.downloads30d，ModelScope 无该口径为 null）、
  trendScore = HF 热度分（stats.trendScore 透传，可缺失——fill_stats.py 从 HF
  trending list 端点匹配，端点只覆盖前 ~4000 名，匹配不到的模型没有该字段；
  ModelScope 无此指标）、hf = HF 仓 id（org/model，仅 config 指向 HF 的条目，
  从 categories/*/data/manifest.json 的 config URL 现取；主页模型热度榜
  hover/点行拼 https://huggingface.co/<hf> 用）（glorysdj 2026-12-31：模型热度榜）、
  family/fam 家族 slug/显示名、
  color 家族色（glorysdj 2026-12-27：主页总览模型带按谱系图口径染色）、
  cfg 有 config.json（谱系图时间谱同款：缺 config 的圈用虚线描边）
  frame / agent：delta30/delta90 近 30/90 天涨星（glorysdj 2026-12-31：主页总览
          「近三个月推理框架涨星榜」直接读 home.json，主页运行时不加载
          frames.json；「近三个月 Agent 框架涨星榜」同款口径，也不加载
          agents.json）——源 json 已有该字段就直接写入，没有则由本脚本
          从其 history 现算：末点 stars − 约 N 天前最近一点的 stars，history
          不足窗口用最早点；trend 是否上过 GitHub Trend（仅源有该字段时写入，
          缺席时前端用近似口径「近 30 天涨星 ≥500」并在 caption 注明）。
          agent 条目同此（glorysdj 2026-12-31 item24）：当前 agents.json 尚无
          这些字段，由 history 现算全量回填（105/105）；日后 gen_agent_data.py
          若回填 delta/trend，本脚本直接透传沿用
  仅 frame：arc 属于「Arc 社区榜」显式成员清单（ARC_REPOS，glorysdj 2026-12-31：
          主页涨星榜扩三 Tab 之一）。按仓库全名（大小写不敏感）匹配 frames.json
          的 repo 字段；在库成员打 arc:true，清单里未进库的仓不打标——并入
          frames.json 后重跑本脚本自动生效。「近一月新引擎」榜不加字段，
          前端按 date（仓创建日）与 home.json generated（生成时刻）现算

Run after gen_web_data / gen_frames_data / gen_agent_data:
  python3 -I tooling/gen_home_data.py
"""
import datetime
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "web" / "data"

# 「Arc 社区榜」显式成员清单（Intel Arc / Xe 生态的社区推理引擎；主页涨星榜三
# Tab 之一，glorysdj 2026-12-31）。显式列成员、按仓库全名（大小写不敏感）匹配，
# 不靠关键词猜——可逐行核对。在库成员在 home.json frame 条目上打 arc:true。
# 注意：后 6 个（urakozz/intel-arc-inference-server 起）是小g item20 待并入的
# 新仓——不在库的暂不打标，合并进 frames.json 后重跑本脚本自动生效。
ARC_REPOS = [
    "nxtlvlyt/b-line",
    "SergiioB/xe-serve",
    "Niluthon/Xenithium",
    "urakozz/intel-arc-inference-server",
    "marfrit/arcint",
    "sybil-solutions/exl3xpu",
    "Red-Weasel/machx-inference-engine",
    "Jumbomuffin777/XeMaya",
    "xigh/herbert-vk-q4",
]
ARC_KEYS = {r.lower() for r in ARC_REPOS}

# model 条目 hf id 来源：manifest 的 config URL（与 tooling/fill_stats.py 同一正则口径）。
# 只认 config 指向 HF/hf-mirror 的条目；ModelScope/无 config 的模型没有 HF 链接。
HF_CFG = re.compile(r"https://(?:hf-mirror\.com|huggingface\.co)/([^/]+/[^/]+)/resolve/")


def hf_by_path() -> dict:
    """categories/*/data/manifest.json → {path: 'org/model'}（仅 config 指向 HF 的条目）。"""
    out = {}
    for p in sorted((ROOT / "categories").glob("*/data/manifest.json")):
        for e in json.loads(p.read_text()):
            m = HF_CFG.match(e.get("config") or "")
            if m and e.get("path"):
                out[e["path"]] = m.group(1)
    return out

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


def delta_from(hist, days: int):
    """由 frames/agents.json 的 history（["YYYY-MM-DD", stars] 升序）现算近 days 天涨星：
    末点 stars − 约 days 天前最近一点的 stars；history 不足窗口时最近点=最早点。
    history 少于 2 点或日期不可解析 → None（字段缺席）。"""
    pts = []
    for p in hist or []:
        try:
            pts.append((datetime.date.fromisoformat(p[0]), p[1]))
        except (ValueError, IndexError, TypeError):
            continue
    if len(pts) < 2:
        return None
    cutoff = pts[-1][0] - datetime.timedelta(days=days)
    base = min(pts[:-1], key=lambda p: abs((p[0] - cutoff).days))
    return pts[-1][1] - base[1]


def main() -> None:
    models = json.loads((DATA / "models.json").read_text())
    frames = json.loads((DATA / "frames.json").read_text())
    agents = json.loads((DATA / "agents.json").read_text())
    try:
        brands = json.loads((ROOT / "web" / "logos" / "brands.json").read_text())
    except (OSError, ValueError):
        brands = {}

    HF = hf_by_path()
    items = []
    for m in models:
        if not m.get("date"):
            continue
        fam = m.get("family") or "misc"
        st = m.get("stats") or {}
        entry = {
            "t": "model",
            "key": m["path"],
            "name": m["label"],
            "band": m["category"],
            "date": m["date"],
            "hot": st.get("likes"),
            "dl30": st.get("downloads30d"),
            "desc": None,
            "url": None,
            "size": m.get("totalB"),
            "act": m.get("activeB"),
            "family": fam,
            "fam": m.get("familyName") or fam,
            "color": fam_color(brands, fam),
            "cfg": bool(m.get("hasConfig")),
        }
        if st.get("trendScore") is not None:
            entry["trendScore"] = st["trendScore"]
        hf = HF.get(m["path"])
        if hf:
            entry["hf"] = hf
        items.append(entry)
    for src, t in (("frames", "frame"), ("agents", "agent")):
        for r in json.loads((DATA / f"{src}.json").read_text())["repos"]:
            if not r.get("created"):
                continue
            desc = (r.get("desc") or "")[:120] or None
            entry = {
                "t": t,
                "key": r["repo"],
                "name": r["short"],
                "band": t,
                "date": r["created"],
                "hot": r.get("stars"),
                "desc": desc,
                "url": r.get("url"),
            }
            if t in ("frame", "agent"):
                # 涨星字段（见 docstring）：数据侧已回填就直接用，没有由 history 现算。
                # frame/agent 同口径：agents.json 若日后回填 delta/trend 也直接透传。
                for win, k in ((30, "delta30"), (90, "delta90")):
                    v = r.get(k)
                    if not isinstance(v, (int, float)) or isinstance(v, bool):
                        v = delta_from(r.get("history"), win)
                    if v is not None:
                        entry[k] = int(v) if isinstance(v, float) and v.is_integer() else v
                # 真实 Trend 徽章：源脚本（gen_frames_data/gen_agent_data）产出的是
                # trend_dates(列表)/trend_days(次数)，兼容旧式 trend(bool)（12-31 修：
                # 此前只认 trend 字段，真实徽章从未进 home.json、前端一直走近似口径）
                if "trend_days" in r or "trend_dates" in r:
                    entry["trend"] = bool(r.get("trend_days") or r.get("trend_dates"))
                elif "trend" in r:
                    entry["trend"] = bool(r["trend"])
            if t == "frame" and r["repo"].lower() in ARC_KEYS:
                entry["arc"] = True
            items.append(entry)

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
    frame_keys = {e["key"].lower() for e in items if e["t"] == "frame"}
    hit = [r for r in ARC_REPOS if r.lower() in frame_keys]
    miss = [r for r in ARC_REPOS if r.lower() not in frame_keys]
    print(f"home.json: {len(items)} entries "
          f"(model {out['counts']['model']}, frame {out['counts']['frame']}, "
          f"agent {out['counts']['agent']}), {n/1024:.0f} KiB")
    print(f"arc 社区榜: {len(hit)}/{len(ARC_REPOS)} 在库已打标（{'/'.join(hit)}）"
          if not miss else
          f"arc 社区榜: {len(hit)}/{len(ARC_REPOS)} 在库已打标；未进库不打标（并入后自动生效）: "
          f"{', '.join(miss)}")
    ag_items = [e for e in items if e["t"] == "agent"]
    cov = sum(1 for e in ag_items
              if isinstance(e.get("delta30"), (int, float))
              and isinstance(e.get("delta90"), (int, float)))
    src = sum(1 for r in json.loads((DATA / "agents.json").read_text())["repos"]
              if isinstance(r.get("delta90"), (int, float)))
    trend_n = sum(1 for e in ag_items if "trend" in e)
    m_items = [e for e in items if e["t"] == "model"]
    m_ts = sum(1 for e in m_items if "trendScore" in e)
    m_dl = sum(1 for e in m_items if isinstance(e.get("dl30"), (int, float)))
    m_hf = sum(1 for e in m_items if "hf" in e)
    print(f"模型热度榜: dl30 {m_dl}/{len(m_items)} · trendScore {m_ts}/{len(m_items)}"
          f"（HF trending 榜前 4000 名匹配到的才有）· hf id {m_hf}/{len(m_items)}")
    print(f"agent 涨星榜 delta 覆盖: {cov}/{len(ag_items)}"
          f"（源已带 delta 字段 {src} 条、history 现算 {cov - src} 条；trend {trend_n} 条）")


if __name__ == "__main__":
    main()
