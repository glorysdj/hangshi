#!/usr/bin/env python3
"""框架分析数据（供 web tab「框架分析」）：release 时间 / RFC 候选 / 热门技术讨论。

用法：
  python3 -I tooling/gen_frame_analysis.py <owner/repo> [owner/repo ...]   # 指定框架：没有就建条目，有就刷 auto 字段
  python3 -I tooling/gen_frame_analysis.py                                 # 刷全部已入库框架的 auto 字段

抓什么（走 gh api，auto 三块）：
  releases：最近 30 个 published release（tag / 日期 / URL），间隔由页面按日期计算
  rfc：label:rfc ∪ 标题含 RFC 的 issue，按 interactions 降序 top 10
  hot：issues（sort=reactions）+ PRs（sort=interactions）合并，按 👍+💬 降序 top 12

保留人工字段：roadmap、features 由人工整理入库（只认仓库明文），脚本只覆盖
releases / rfc / hot 三块，不动条目里的其它键。

环境变量：FRAME_ANALYSIS_OUT 可覆盖输出路径（测试用）。
输出：web/data/frame_analysis.json
"""
import json, os, re, shutil, subprocess, sys, time
from datetime import datetime, timezone
from pathlib import Path

OUT = Path(os.environ.get("FRAME_ANALYSIS_OUT")
           or Path(__file__).resolve().parent.parent / "web" / "data" / "frame_analysis.json")

def gh_bin():
    p = shutil.which("gh")
    return p or str(Path.home() / "glorysdj" / "bin" / "gh")

GH = gh_bin()

def gh_api(path, params=None, retries=4):
    cmd = [GH, "api", "-X", "GET", path]
    for k, v in (params or {}).items():
        cmd += ["-f", f"{k}={v}"]
    for k in range(retries):
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode == 0:
            return json.loads(r.stdout or "{}")
        if k < retries - 1:
            time.sleep(15 * (k + 1))
            continue
        raise RuntimeError(f"gh api {path} failed: {r.stderr.strip()[:200]}")

def fetch(repo, old=None):
    """old = 该框架上一版数据（用于保留人工字段：cadence / topic / summary）。"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    meta = gh_api(f"repos/{repo}")
    old = old or {}
    keep_topic = {it.get("url"): it.get("topic") for it in (old.get("hot") or {}).get("items", [])
                  if it.get("topic") and it.get("topic") != "?"}
    keep_summary = {it.get("url"): it.get("summary") for it in (old.get("rfc") or {}).get("items", [])
                    if it.get("summary") and not it.get("summary_auto")}
    # --- releases：published、非 draft、非 prerelease、非 rc 类 tag，按 published_at 降序，cap 30 ---
    # vLLM 这类仓库把 rc 当正式 release 发（无 prerelease 标记），按 tag 后缀兜底过滤
    rel = [r for r in gh_api(f"repos/{repo}/releases", {"per_page": 100})
           if not r.get("draft") and not r.get("prerelease") and r.get("published_at")
           and not re.search(r"(?i)[-.]?(rc|alpha|beta|preview|dev)\d+$",
                             r.get("tag_name") or r.get("name") or "")]
    rel.sort(key=lambda r: r["published_at"], reverse=True)
    releases = {
        "evidence": f"GitHub releases API（抓取于 {today}）· 间隔由页面按日期计算",
        "items": [{"version": r.get("tag_name") or r.get("name"),
                   "date": r["published_at"][:10], "url": r["html_url"]}
                  for r in rel[:30]],
    }
    old_cad = (old.get("releases") or {}).get("cadence")
    if old_cad and old_cad != "?":
        releases["cadence"] = old_cad  # 人工写过的发布节奏，重抓保留
    # --- rfc：label:rfc ∪ 标题含 RFC ---
    seen, rfc = set(), []
    for q in (f"repo:{repo} type:issue label:rfc",
              f'repo:{repo} type:issue RFC in:title'):
        try:
            res = gh_api("search/issues", {"q": q, "sort": "interactions",
                                           "order": "desc", "per_page": 10})
        except RuntimeError:
            continue
        for it in res.get("items", []):
            if it["number"] in seen:
                continue
            seen.add(it["number"])
            pr = it.get("pull_request")
            state = "merged" if (pr and pr.get("merged_at")) else it.get("state", "?")
            summary = keep_summary.get(it["html_url"]) or " ".join((it.get("body") or "").split())[:140]
            rfc.append({"id": f"#{it['number']}", "title": it["title"],
                        "date": it["created_at"][:10], "state": state,
                        "summary": summary or "?", "url": it["html_url"]})
    rfc.sort(key=lambda x: x["date"], reverse=True)
    rfc_block = {"evidence": f"GitHub search/issues：label:rfc ∪ 标题含 RFC，按互动排序（抓取于 {today}）· summary 为正文首行截断，非人工归纳",
                 "items": rfc[:10]}
    # --- hot：issues 按 reactions + PRs 按 interactions，合并按 👍+💬 数值降序 ---
    hot = []
    for q, srt, kind in ((f"repo:{repo} is:issue", "reactions", "issue"),
                         (f"repo:{repo} is:pr", "interactions", "pr")):
        try:
            res = gh_api("search/issues", {"q": q, "sort": srt,
                                           "order": "desc", "per_page": 12})
        except RuntimeError:
            continue
        for it in res.get("items", []):
            n = (it.get("reactions") or {}).get("total_count", 0) + it.get("comments", 0)
            hot.append((n, {"kind": kind, "title": it["title"],
                            "date": it["created_at"][:10],
                            "heat": f"{(it.get('reactions') or {}).get('total_count', 0)} 👍 · {it.get('comments', 0)} 💬",
                            "topic": keep_topic.get(it["html_url"], "?"),  # 人工归纳的主题，重抓时按 url 继承
                            "url": it["html_url"]}))
    hot.sort(key=lambda t: -t[0])
    hot_block = {"evidence": f"GitHub search/issues：issue 按 reactions、PR 按 interactions，合并后按 👍+💬 降序（抓取于 {today}）· topic 待人工归纳",
                 "items": [d for _, d in hot[:12]]}
    return meta, releases, rfc_block, hot_block

def main():
    args = sys.argv[1:]
    data = {"generated": "", "by": "", "source": "", "schema": {}, "frameworks": []}
    if OUT.exists():
        data = json.loads(OUT.read_text())
    data.setdefault("frameworks", [])
    by_repo = {fw["repo"].lower(): fw for fw in data["frameworks"]}

    targets = args or [fw["repo"] for fw in data["frameworks"]]
    if not targets:
        print("没有框架可刷：先 python3 -I tooling/gen_frame_analysis.py <owner/repo>")
        return

    for repo in targets:
        try:
            meta, releases, rfc_block, hot_block = fetch(repo, by_repo.get(repo.lower()))
        except Exception as e:
            print(f"[skip] {repo}: {e}")
            continue
        fw = by_repo.get(repo.lower())
        if fw is None:
            fw = {"repo": meta.get("full_name", repo), "short": "", "url": meta.get("html_url", "")}
            data["frameworks"].append(fw)
            by_repo[repo.lower()] = fw
        fw["url"] = meta.get("html_url", fw.get("url", ""))
        if not fw.get("short"):
            fw["short"] = meta.get("name") or repo.split("/")[-1]
        fw["releases"], fw["rfc"], fw["hot"] = releases, rfc_block, hot_block
        print(f"[ok] {fw['repo']}: releases={len(releases['items'])} rfc={len(rfc_block['items'])} hot={len(hot_block['items'])}")

    data["generated"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    data["by"] = "GitHub Action" if os.environ.get("GITHUB_ACTIONS") else "Ice Bear"
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    print(f"→ {OUT}")

if __name__ == "__main__":
    main()
