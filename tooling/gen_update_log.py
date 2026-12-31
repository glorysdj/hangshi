#!/usr/bin/env python3
"""生成 web/data/updatelog.json —— 首页「更新汇报」区块的一条更新要点。

对比【工作区现数据】vs【git 历史旧数据】，把本次更新的要点追加成一条 entry：
  {"time": ISO(UTC), "mode": <模式>, "bullets": ["…", "…"]}
只留最近 8 条、新在上；无变化也记一条（bullets=["无变化"]）。

要点来源（四份数据全比，与模式无关；perf.json 只为统计 fetch_perf 覆盖）：
  models.json  条目数变化、新增/删除模型（按 path=models/<org>/<model>，即模型名）、
               date/stats/perf 覆盖数变化（fill_dates / fill_stats / fetch_perf 效果）
  frames.json  条目数、新增/删除仓（按 repo）、总 stars 变化、涨星 Top5（repo +N）、
               trend 徽章数（trend_days>0）、desc 覆盖数
  agents.json  同 frames（agent 链刚加了 desc/trend 字段，这里正好看到效果）
  home.json    counts 三带变化、新增/删除条目（按 t+key）

旧数据必须走 `git show <ref>:<path>`：gen_* 脚本已把新数据写进工作区，
工作区读到的就是新数据，旧版只存在于 git 历史。

用法（无网络、纯本地）：
  python3 -I tooling/gen_update_log.py [--against REF] [--mode MODE]
    REF  旧数据 ref，默认 HEAD（更新链收尾时 HEAD = 上一次提交的旧数据）
    MODE home/lineage/frames/agents/all/schedule；缺省读环境变量 UPDATE_MODE
"""
import argparse
import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOG_PATH = ROOT / "web" / "data" / "updatelog.json"
KEEP = 8        # updatelog.json 只留最近 8 条、新在上
LIST_CAP = 10   # 新增/删除列表最多列 10 个，多出的折叠成「等 N 项」


def load_work(rel: str):
    p = ROOT / rel
    if not p.exists():
        return None
    return json.loads(p.read_text(encoding="utf-8"))


def load_git(ref: str, rel: str):
    """旧数据只能从 git 取（工作区已被 gen_* 写成新数据）。取不到返回 None。"""
    try:
        out = subprocess.run(["git", "show", f"{ref}:{rel}"], cwd=str(ROOT),
                             capture_output=True, text=True, check=True)
        return json.loads(out.stdout)
    except Exception:
        return None


def to_int(v):
    """frames/agents 里 stars/trend_days 是字符串；转不动返回 None。"""
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


def fmt_list(items, cap=LIST_CAP):
    items = list(items)
    if not items:
        return None
    head = ", ".join(items[:cap])
    return f"{head} 等 {len(items)} 项" if len(items) > cap else head


def add_remove(old_keys, new_keys, fmt):
    """返回 (新增 bullet 尾串, 删除 bullet 尾串)，fmt(key) 出展示名。"""
    added = sorted(set(new_keys) - set(old_keys))
    removed = sorted(set(old_keys) - set(new_keys))
    return fmt_list(fmt(k) for k in added), fmt_list(fmt(k) for k in removed)


def cmp_models(old, new, bullets, perf_old, perf_new):
    def disp(k):
        return k.removeprefix("models/")

    def mmap(data):
        out = {}
        for e in data or []:
            k = e.get("path") or f"{e.get('category')}/{e.get('key')}"
            out[k] = True
        return out

    om, nm = mmap(old), mmap(new)
    if len(om) != len(nm):
        bullets.append(f"模型条目 {len(om)}→{len(nm)}")
    added, removed = add_remove(om, nm, disp)
    if added:
        bullets.append(f"模型新增: {added}")
    if removed:
        bullets.append(f"模型删除: {removed}")
    # date/stats 覆盖（fill_dates / fill_stats 效果）
    for field, label in (("date", "date"), ("stats", "stats")):
        co = sum(1 for e in (old or []) if e.get(field))
        cn = sum(1 for e in (new or []) if e.get(field))
        if co != cn:
            bullets.append(f"模型 {label} 覆盖 {co}→{cn}")
    # perf 覆盖（fetch_perf 效果；perf.json 只为这一项统计，main 里取好传入）
    po, pn = perf_old, perf_new
    if isinstance(po, dict) and isinstance(pn, dict) and len(po) != len(pn):
        bullets.append(f"模型 perf 覆盖 {len(po)}→{len(pn)}")


def cmp_repos(tag, old, new, bullets):
    """frames.json / agents.json：repos 列表按 repo 对比。"""
    def rmap(data):
        out = {}
        for e in (data or {}).get("repos", []):
            r = e.get("repo")
            if r:
                out[r] = e
        return out

    om, nm = rmap(old), rmap(new)
    if len(om) != len(nm):
        bullets.append(f"{tag} {len(om)}→{len(nm)}")
    added, removed = add_remove(om, nm, lambda k: k)
    if added:
        bullets.append(f"{tag} 新增: {added}")
    if removed:
        bullets.append(f"{tag} 删除: {removed}")
    so = sum(to_int(e.get("stars")) or 0 for e in om.values())
    sn = sum(to_int(e.get("stars")) or 0 for e in nm.values())
    if so != sn:
        bullets.append(f"{tag} 总 stars {so:,}→{sn:,}（{sn - so:+,}）")
    gains = []
    for r in om.keys() & nm.keys():
        a, b = to_int(om[r].get("stars")), to_int(nm[r].get("stars"))
        if a is not None and b is not None and b > a:
            gains.append((b - a, r))
    gains.sort(reverse=True)
    top = [f"{r} +{g:,}" for g, r in gains[:5]]
    if top:
        bullets.append(f"{tag} 涨星 Top5: {', '.join(top)}")
    t_o = sum(1 for e in om.values() if (to_int(e.get("trend_days")) or 0) > 0)
    t_n = sum(1 for e in nm.values() if (to_int(e.get("trend_days")) or 0) > 0)
    if t_o != t_n:
        bullets.append(f"{tag} trend 徽章 {t_o}→{t_n}")
    d_o = sum(1 for e in om.values() if e.get("desc"))
    d_n = sum(1 for e in nm.values() if e.get("desc"))
    if d_o != d_n:
        bullets.append(f"{tag} desc 覆盖 {d_o}→{d_n}")


def cmp_home(old, new, bullets):
    def disp(k):
        t, key = k.split(":", 1)
        return f"{t}:{key.removeprefix('models/')}"

    def imap(data):
        return {f"{e.get('t')}:{e.get('key')}": True for e in (data or {}).get("items", [])}

    om, nm = imap(old), imap(new)
    co, cn = (old or {}).get("counts", {}), (new or {}).get("counts", {})
    parts = [f"{k} {co.get(k, 0)}→{cn.get(k, 0)}"
             for k in ("model", "frame", "agent") if co.get(k, 0) != cn.get(k, 0)]
    if parts:
        bullets.append("home 计数 " + " · ".join(parts))
    added, removed = add_remove(om, nm, disp)
    if added:
        bullets.append(f"home 新增: {added}")
    if removed:
        bullets.append(f"home 删除: {removed}")


def main():
    ap = argparse.ArgumentParser(description="生成首页「更新汇报」一条 entry（对比工作区新数据 vs git 旧数据）")
    ap.add_argument("--against", default="HEAD",
                    help="旧数据 ref，默认 HEAD（链收尾时 HEAD=上次提交的旧数据）；回填对比可指旧 commit")
    ap.add_argument("--mode", default=os.environ.get("UPDATE_MODE") or "unknown",
                    help="更新模式 home/lineage/frames/agents/all/schedule；缺省读环境变量 UPDATE_MODE")
    args = ap.parse_args()

    files = {name: f"web/data/{name}.json" for name in ("models", "frames", "agents", "home")}
    work, git = {}, {}
    for name, rel in files.items():
        work[name] = load_work(rel)
        git[name] = load_git(args.against, rel)
        if work[name] is None:
            raise SystemExit(f"updatelog: 工作区缺 {rel}，先跑对应 gen_* 脚本")
        if git[name] is None:
            n = len(work[name]) if hasattr(work[name], "__len__") else 0
            print(f"!! {rel} 在 {args.against} 无旧版，按首次生成计", flush=True)

    bullets = []
    cmp_models(git["models"], work["models"], bullets,
               load_git(args.against, "web/data/perf.json"), load_work("web/data/perf.json"))
    cmp_repos("推理框架", git["frames"], work["frames"], bullets)
    cmp_repos("Agent 框架", git["agents"], work["agents"], bullets)
    cmp_home(git["home"], work["home"], bullets)

    entry = {
        "time": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "mode": args.mode,
        "bullets": bullets or ["无变化"],
    }
    log = []
    if LOG_PATH.exists():
        try:
            log = json.loads(LOG_PATH.read_text(encoding="utf-8"))
        except Exception:
            log = []
        if not isinstance(log, list):
            log = []
    log.insert(0, entry)
    del log[KEEP:]
    LOG_PATH.write_text(json.dumps(log, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"updatelog: 追加 1 条（mode={args.mode}, against={args.against}），文件共 {len(log)} 条", flush=True)
    for b in entry["bullets"]:
        print("  ·", b, flush=True)


if __name__ == "__main__":
    main()
