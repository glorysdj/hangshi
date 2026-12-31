#!/usr/bin/env python3
"""Generate web/data/hot.json — 周热点简报 (weekly hot brief).

六个来源，每个一条 {key,name,status,note,items:[{title,url,meta,ts}]}：
  hn           HN Algolia API，近 7 天 front_page 按 points 取 Top20
  gh_trending  github.com/trending?since=daily HTML，全语言 Top25（带当日新增 star）
  producthunt  www.producthunt.com/feed Atom，近 7 天 Top10
  reddit       r/technology r/artificial r/programming 的 top.json?t=week，合并按分取 Top10
               （本机/数据中心 IP 常 403：UA+重试后仍失败则 status=blocked，不阻塞其它源）
  zhihu        知乎官方热榜 API 空响应不可用 → tophub.today 镜像，note 注明
  x_hot        X 无免费公开接口 → status=unavailable，绝不造假数据

输出 {generated, window_days:7, sources:[...]}。
本机跑走 ~/.bashrc 的 Intel 代理（requests 默认读环境代理），CI 直连。

  python3 -I tooling/gen_hot_data.py
"""
import datetime
import html as htmlmod
import json
import pathlib
import re
import time
import xml.etree.ElementTree as ET

import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "web" / "data"
WINDOW_DAYS = 7
TIMEOUT = 25
UA = ("Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0")


def get(url: str, *, tries: int = 3, backoff: float = 4.0, headers: dict | None = None):
    h = {"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9,zh-CN;q=0.8"}
    if headers:
        h.update(headers)
    last = "request failed"
    for i in range(tries):
        try:
            r = requests.get(url, headers=h, timeout=TIMEOUT)
            if r.status_code == 200:
                return r
            last = f"HTTP {r.status_code}"
        except requests.RequestException as e:
            last = f"{type(e).__name__}: {e}"
        if i < tries - 1:
            time.sleep(backoff * (i + 1))
    raise RuntimeError(last)


def clean(s: str) -> str:
    s = htmlmod.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    return re.sub(r"\s+", " ", s).strip()


def iso(d: datetime.datetime) -> str:
    return d.isoformat(timespec="seconds")


def day(d: datetime.datetime) -> str:
    return d.date().isoformat()


# ---- sources ----------------------------------------------------------------

def src_hn(now: datetime.datetime) -> dict:
    t0 = int(now.timestamp()) - WINDOW_DAYS * 86400
    url = ("https://hn.algolia.com/api/v1/search?tags=front_page"
           f"&numericFilters=created_at_i>{t0}&hitsPerPage=1000")
    j = get(url).json()
    hits = [h for h in j.get("hits", []) if h.get("title")]
    hits.sort(key=lambda h: h.get("points") or 0, reverse=True)
    items = []
    for h in hits[:20]:
        hn_url = f"https://news.ycombinator.com/item?id={h.get('objectID')}"
        ext = h.get("url")
        items.append({
            "title": h["title"],
            "url": ext or hn_url,
            "meta": (f"▲ {h.get('points') or 0} · {h.get('num_comments') or 0} 评论"
                     + ("" if ext else "（HN 讨论帖）")),
            "ts": (h.get("created_at") or "")[:10],
        })
    return {"items": items, "note": "HN Algolia API，front_page 近 7 天按分数"}


def src_gh_trending(now: datetime.datetime) -> dict:
    h = get("https://github.com/trending?since=daily").text
    arts = re.findall(r'<article class="Box-row">(.*?)</article>', h, re.S)
    items = []
    for a in arts[:25]:
        m = re.search(r'<h2[^>]*>\s*<a[^>]*href="(/[^"]+)"', a)
        if not m:
            continue
        repo = m.group(1).strip("/")
        desc = re.search(r'<p class="col-9[^"]*">(.*?)</p>', a, re.S)
        lang = re.search(r'itemprop="programmingLanguage">([^<]+)<', a)
        stars = re.search(r'stargazers"[^>]*>[\s\S]*?([\d,]+)\s*</a>', a)
        today = re.search(r'([\d,]+)\s*stars? today', a)
        bits = []
        if lang:
            bits.append(lang.group(1).strip())
        if stars:
            bits.append(f"⭐ {stars.group(1)}")
        if today:
            bits.append(f"+{today.group(1)} 今日")
        d = clean(desc.group(1)) if desc else ""
        if d:
            bits.append(d[:80])
        items.append({
            "title": repo,
            "url": f"https://github.com{m.group(1)}",
            "meta": " · ".join(bits),
            "ts": day(now),
        })
    return {"items": items, "note": "GitHub Trending daily，全语言，含当日新增 star"}


def src_producthunt(now: datetime.datetime) -> dict:
    root = ET.fromstring(get("https://www.producthunt.com/feed").text)
    ns = {"a": "http://www.w3.org/2005/Atom"}
    cutoff = now - datetime.timedelta(days=WINDOW_DAYS)
    rows = []
    for e in root.findall("a:entry", ns):
        title = (e.findtext("a:title", "", ns) or "").strip()
        if not title:
            continue
        link = next((l.get("href") for l in e.findall("a:link", ns)
                     if l.get("rel") == "alternate"), "")
        pub_raw = e.findtext("a:published", "", ns) or ""
        pub = None
        try:
            pub = datetime.datetime.fromisoformat(pub_raw)
        except ValueError:
            pass
        if pub and pub < cutoff:
            continue
        author = (e.findtext("a:author/a:name", "", ns) or "").strip()
        desc = re.sub(r"\s*(Discussion \| Link)\s*$", "",
                      clean(e.findtext("a:content", "", ns) or ""))[:90]
        bits = ([f"by {author}"] if author else []) + ([desc] if desc else [])
        rows.append((pub, {
            "title": title,
            "url": link,
            "meta": " · ".join(bits),
            "ts": iso(pub) if pub else "",
        }))
    rows.sort(key=lambda r: r[0] or now, reverse=True)
    return {"items": [r[1] for r in rows[:10]],
            "note": f"Product Hunt Atom feed，近 {WINDOW_DAYS} 天"}


def src_reddit(now: datetime.datetime) -> dict:
    subs = ["technology", "artificial", "programming"]
    rows, errs = [], []
    for sub in subs:
        try:
            j = get(f"https://www.reddit.com/r/{sub}/top.json?t=week&limit=25").json()
            for c in (j.get("data") or {}).get("children", []):
                d = c.get("data") or {}
                if d.get("stickied") or not d.get("title"):
                    continue
                ext = d.get("url") or ""
                perm = f"https://www.reddit.com{d.get('permalink', '')}"
                pub = datetime.datetime.fromtimestamp(
                    d.get("created_utc") or 0, datetime.timezone.utc)
                if pub < now - datetime.timedelta(days=WINDOW_DAYS):
                    continue
                rows.append((d.get("score") or 0, {
                    "title": d["title"],
                    "url": ext if ext.startswith("http") and "reddit.com" not in ext else perm,
                    "meta": f"r/{sub} · ▲ {d.get('score') or 0}",
                    "ts": iso(pub),
                }))
        except Exception as e:  # 本机/数据中心 IP 常见 403
            det = f" {str(e)[:60]}" if isinstance(e, RuntimeError) else ""
            errs.append(f"r/{sub}: {type(e).__name__}{det}")
    rows.sort(key=lambda r: r[0], reverse=True)
    items = [r[1] for r in rows[:10]]
    if not items:
        return {"items": [], "status": "blocked",
                "note": "Reddit 拒绝本机请求（" + "；".join(errs)[:200]
                        + "）；GitHub Actions runner 上通常可通"}
    note = f"r/{'、r/'.join(subs)} top?t=week，按分数合并"
    if errs:
        note += "；部分版块失败：" + "；".join(errs)[:200]
    return {"items": items, "note": note}


def src_zhihu(now: datetime.datetime) -> dict:
    h = get("https://tophub.today/n/mproPpoq6O").text
    rows = re.findall(
        r'<td class="al">\s*<div><a href="([^"]+)"[^>]*>([^<]+)</a></div>\s*'
        r'(?:<div class="item-desc">([^<]*)</div>)?', h)
    items = []
    for url, title, hot in rows[:10]:
        items.append({
            "title": clean(title),
            "url": url,
            "meta": clean(hot) or "知乎热榜",
            "ts": day(now),
        })
    return {"items": items,
            "note": "数据经 tophub.today 镜像（知乎官方热榜 API 返回空，不可用）"}


def src_x_hot(now: datetime.datetime) -> dict:
    return {"items": [], "status": "unavailable",
            "note": "X 无免费公开时间线接口（Nitter 实例全部失效，官方读取接口付费）；"
                    "单条推文可经 api.fxtwitter.com 获取，不做批量造假"}


SOURCES = [
    ("hn", "HN 热榜", src_hn),
    ("gh_trending", "GitHub Trending", src_gh_trending),
    ("producthunt", "Product Hunt", src_producthunt),
    ("reddit", "Reddit", src_reddit),
    ("zhihu", "知乎热榜", src_zhihu),
    ("x_hot", "X 热点", src_x_hot),
]


def main() -> None:
    now = datetime.datetime.now().astimezone()
    sources = []
    for key, name, fn in SOURCES:
        try:
            r = fn(now)
        except Exception as e:
            r = {"items": [], "status": "blocked",
                 "note": f"抓取失败：{type(e).__name__}: {e}"[:300]}
        items = r.get("items") or []
        status = r.get("status") or ("ok" if items else "blocked")
        if not items and status == "ok":
            status = "blocked"
        sources.append({"key": key, "name": name, "status": status,
                        "note": r.get("note") or "", "items": items})
        print(f"{key:12s} {status:12s} {len(items):3d} 条  {r.get('note') or ''}")

    out = {"generated": iso(now), "window_days": WINDOW_DAYS, "sources": sources}
    (DATA / "hot.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    n = len((DATA / "hot.json").read_text().encode())
    ok = sum(1 for s in sources if s["status"] == "ok")
    print(f"hot.json: {len(sources)} 源（ok {ok}），{n / 1024:.0f} KiB")


if __name__ == "__main__":
    main()
