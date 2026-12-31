#!/usr/bin/env python3
"""Trending 未入库候选发现（每日发现步，2026-12-31）：只列候选，不自动入库。

近 TREND_CAND_DAYS（默认 14）天 GitHub Trending 每日存档（larsbijl/trending_archive，
分语言榜单）里出现过的仓，与 frames.json + agents.json 在册清单做差集 = 候选；
gh api 批量核一遍现值（CAND_WORKERS=6 并发；404/已删除/archived 剔除），markdown
表写 stdout（CI 步转 $GITHUB_STEP_SUMMARY）。入库照旧人工过目（同 discover_new 的
org-watch 口径）。

在册判断两层（glorysdj 2026-12-31）：trending 仓名命中 entry.repo，或命中
entry.path（去 models/ 前缀的 HF 路径尾段）——后者管“同一个仓在库里以别的名字
入库”的情形（path 由 build_path_map.py 维护）。

delta14 过滤（glorysdj 2026-12-31）：近 14 天 star 增量（delta14）< CAND_MIN_DELTA
（默认 10）的候选不展示——目标是刷掉「上过 Trending 但实际不涨星」的仓。本环境
stargazers 接口已下线、存档又不带星数，delta 取本脚本自观测快照：
tooling/trending_seen.json = {repo: {"d0": 首次观测日, "s0": 当时星数,
"d1": 最近观测日, "s1": 最近星数}}，每轮对全部窗口内非在册仓 upsert；
delta = 现值 − s0，要求首次观测在 ≥7 天前（窗口太短算「基线未知」照展示，
快照攒够后过滤逐步生效）。404/archived 的仓不进快照（观测不到）。

展示：按 delta（未知按 -1）降序、同分按上榜天数降序，最多 CAND_TOP（默认 60）行。
env：TREND=0 关闭；TREND_CAND_DAYS（14）、CAND_WORKERS（6）、CAND_MIN_DELTA（10）、
     CAND_TOP（60）。
用法：python3 -I tooling/trending_candidates.py    # stdout = markdown（CI 进 summary）
"""
import base64
import json, os, re, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, date, timedelta, timezone
from pathlib import Path

def gh_bin():
    p = shutil.which("gh")
    return p or str(Path.home() / "glorysdj" / "bin" / "gh")


GH = gh_bin()
HERE = Path(__file__).resolve().parent
TREND_REPO = "larsbijl/trending_archive"  # GitHub Trending 每日存档（2014-08 起，日更，分语言榜）
DAYS = int(os.environ.get("TREND_CAND_DAYS", "14"))
WORKERS = int(os.environ.get("CAND_WORKERS", "6"))
MIN_DELTA = int(os.environ.get("CAND_MIN_DELTA", "10"))
TOP = int(os.environ.get("CAND_TOP", "60"))
SEEN = HERE / "trending_seen.json"
# 存档行格式 = `* [owner/repo](https://github.com/owner/repo): 描述`；按 URL 取仓名最稳
TREND_LINE = re.compile(r"\]\(https://github\.com/([A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+)/?\)")


def registry():
    """在册清单两层：frames/agents 条目 repo ∪ path（去 models/ 前缀），都小写。"""
    reg = set()
    for name in ("frames.json", "agents.json"):
        p = HERE.parent / "web" / "data" / name
        try:
            for e in json.loads(p.read_text()).get("repos", []):
                reg.add(e["repo"].lower())
                path = (e.get("path") or "")
                if path.startswith("models/"):
                    reg.add(path[7:].lower())
        except Exception as exc:
            print(f"  warn: 读 {name} 失败（该清单缺席）: {exc}", file=sys.stderr)
    return reg


def gh_json(api):
    r = subprocess.run([GH, "api", api], capture_output=True, text=True)
    if r.returncode != 0:
        return None
    try:
        return json.loads(r.stdout)
    except Exception:
        return None


def main():
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if os.environ.get("TREND", "1") == "0":
        print("TREND=0 → 跳过 Trending 候选发现")
        return
    start = (date.fromisoformat(today) - timedelta(days=DAYS)).isoformat()
    tree = gh_json(f"repos/{TREND_REPO}/git/trees/HEAD?recursive=1")
    if tree is None:
        print("trending_archive trees 拉取失败 → 本轮跳过")
        return
    listed = []
    for e in tree.get("tree", []):
        if e.get("type") != "blob":
            continue
        m = re.search(r"(\d{4}-\d{2}-\d{2})\.md$", e["path"])  # 文件名=日期；兼容各年目录布局
        if m and start <= m.group(1) <= today:
            listed.append((m.group(1), e["path"]))
    listed.sort()
    hits = {}  # repo_lower -> [上榜日期...]（同日多语言榜去重）
    for d0, p in listed:
        c = gh_json(f"repos/{TREND_REPO}/contents/{p}")
        if not c or "content" not in c:
            continue
        md = base64.b64decode(c["content"]).decode("utf-8", "replace")
        for m in TREND_LINE.finditer(md):
            hits.setdefault(m.group(1).lower(), set()).add(d0)
    reg = registry()
    cands = sorted(r for r in hits if r not in reg and r != TREND_REPO.lower())
    # gh api 批量核现值（并发）；404/删除/archived → None 剔除
    def check(repo):
        m = gh_json(f"repos/{repo}")
        if not m or m.get("archived"):
            return repo, None
        return repo, int(m.get("stargazers_count") or 0)
    with ThreadPoolExecutor(max_workers=WORKERS) as ex:
        stars = dict(ex.map(check, cands))
    # upsert 自观测快照（delta14 基线）
    try:
        seen = json.loads(SEEN.read_text()) if SEEN.exists() else {}
    except Exception:
        seen = {}
    for repo, s in stars.items():
        if s is None:
            continue
        v = seen.get(repo)
        if v is None:
            seen[repo] = {"d0": today, "s0": s, "d1": today, "s1": s}
        else:
            v["d1"], v["s1"] = today, s
            if s < v.get("s0", s):  # star 理论上不降；脏数据把基线也刷新
                v["d0"], v["s0"] = today, s
    prune = (date.fromisoformat(today) - timedelta(days=DAYS * 3)).isoformat()
    seen = {k: v for k, v in seen.items() if v["d1"] >= prune}
    SEEN.write_text(json.dumps(seen, ensure_ascii=False, sort_keys=True) + "\n")
    # delta14 过滤 + 组表
    rows, hidden = [], 0
    floor = (date.fromisoformat(today) - timedelta(days=7)).isoformat()
    for repo in cands:
        s = stars.get(repo)
        if s is None:
            continue
        v = seen.get(repo)
        delta, dwin = None, None
        if v and v["d0"] <= floor:  # 基线至少 7 天前，窗口可信度足够判「不涨星」
            delta = s - v["s0"]
            dwin = (date.fromisoformat(today) - date.fromisoformat(v["d0"])).days
        if delta is not None and delta < MIN_DELTA:
            hidden += 1
            continue
        rows.append((repo, s, delta, dwin, len(hits[repo])))
    rows.sort(key=lambda x: (-(x[2] if x[2] is not None else -1), -x[4], -x[1]))
    print(f"### Trending 未入库候选（近 {DAYS} 天上榜、不在 frames/agents 在册清单）")
    print()
    print(f"窗口内上榜 {len(hits)} 仓 → 未在册 {len(cands)}（gh 不可达/archived 剔除 "
          f"{len(cands) - len(rows) - hidden}）→ delta≈{DAYS}天<{MIN_DELTA} 隐藏 {hidden} → "
          f"展示 {min(len(rows), TOP)}。基线快照 tooling/trending_seen.json（新仓首见当轮标「基线未知」）。")
    print()
    print("| 候选仓 | stars | 近窗涨星Δ | 上榜天数 |")
    print("|---|---:|---:|---:|")
    for repo, s, delta, dwin, n in rows[:TOP]:
        dtxt = f"+{delta:,}/{dwin}d" if delta is not None else "基线未知"
        print(f"| {repo} | {s:,} | {dtxt} | {n} |")
    if not rows:
        print("| （无——上榜仓均已在册或均低增长被隐藏） | | | |")


if __name__ == "__main__":
    main()
