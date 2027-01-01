#!/usr/bin/env python3
"""Generate web/data/hot.json — 周热点简报 (weekly hot brief).

六个来源，每个一条 {key,name,status,note,items:[{title,url,meta,ts}]}：
  hn           HN Algolia API，近 7 天 front_page 按 points 取 Top20
  gh_trending  github.com/trending?since=daily HTML，全语言 Top25（带当日新增 star）
  producthunt  www.producthunt.com/feed Atom，近 7 天 Top10
  reddit       r/technology r/artificial r/programming 的 top.json?t=week，合并按分取 Top10
               （本机/数据中心 IP 常 403：UA+重试后仍失败则 status=blocked，不阻塞其它源）
  zhihu        知乎官方热榜 API 空响应不可用 → tophub.today 镜像，note 注明
  x_hot        无可用小号 cookie → status=unavailable 占位（历史文案，绝不造假）；
               有 cookie（env HANGSHI_X_COOKIES 指向 JSON，或默认
               ~/glorysdj/hangshi-x/x-cookies.json，需 auth_token+ct0 两值）时经
               twikit 小号登录 search_tweet 采集近 7 天按赞+浏览 Top10；
               twikit 缺失/采集异常 → 占位文案 + blocked note，同样不造假

zh 翻译（glorysdj 2026-12-31：简报全英文要中文）：每条非中文 item 生成 zh 字段。
翻译目标：hn/x_hot 译 title；gh_trending/producthunt 译 desc（title=仓库/产品
专有名词不译；无描述的条目自然缺 zh）。首选 Google gtx（非官方免费端点，CI runner 也可
达），兜底 MyMemory；逐条串行、单请求 8s 超时、失败重试 1 次后换兜底，仍失败则
该条缺 zh（其余字段不受影响）。含中文字符的标题/描述（知乎等）直接跳过。

inference_watch（glorysdj 2027-01-01）：对六源全部条目做关键词主题聚合的
「LLM 推理技术热点」分析块（主题词表=口径本身，去重后按主题分组；纯确定性，
无模型臆测），随 hot.json 输出并渲染在六列简报之后。

输出 {generated, window_days:7, sources:[...], inference_watch:{note,themes}}。
本机跑走 ~/.bashrc 的 Intel 代理（requests 默认读环境代理；twikit 走 httpx，
显式 trust_env=True），CI 直连且无 cookie（行为与旧版完全一致）。

  python3 -I tooling/gen_hot_data.py                        # 全量（每周日 CI 用）
  python3 -I tooling/gen_hot_data.py --no-translate         # 调试：跳过 zh 翻译
  python3 -I tooling/gen_hot_data.py --x-patch [--dry-run]  # 只补丁远端 hot.json 的
                                                            # x_hot 一条（gh api 读写
                                                            # main，不写本地工作区）
"""
import asyncio
import base64
import datetime
import html as htmlmod
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

import requests

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "web" / "data"
WINDOW_DAYS = 7
TIMEOUT = 25
TRANS_TIMEOUT = 8            # 翻译单请求超时（glorysdj 2026-12-31）
UA = ("Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0")

# x_hot 采集口径（cookie 只从 env/本机文件读，绝不写进 repo 或日志）
X_COOKIE_DEFAULT = "/home/arda/glorysdj/hangshi-x/x-cookies.json"
X_QUERY = "LLM OR AI OR 大模型"
X_TARGET = 50   # 搜索翻页采集目标条数（twikit 单页上限 20，分页凑）
X_TOP = 10      # 按 likes+views 排序后输出条数
X_PLACEHOLDER_NOTE = ("X 无免费公开时间线接口（Nitter 实例全部失效，官方读取接口付费）；"
                      "单条推文可经 api.fxtwitter.com 获取，不做批量造假")
GH_REPO = "glorysdj/hangshi"
HOT_PATH = "web/data/hot.json"


def get(url: str, *, tries: int = 3, backoff: float = 4.0,
        timeout: float = TIMEOUT, headers: dict | None = None):
    h = {"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9,zh-CN;q=0.8"}
    if headers:
        h.update(headers)
    last = "request failed"
    for i in range(tries):
        try:
            r = requests.get(url, headers=h, timeout=timeout)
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


# ---- zh 翻译（gtx 首选 / MyMemory 兜底；串行、8s、重试 1 次，失败缺 zh）------

CJK_TOK = re.compile("[一-鿿]")   # CJK 统一表意文字基本平面 U+4E00–U+9FFF


def is_cjk(s: str) -> bool:
    return any("一" <= c <= "鿿" for c in s)


GLOSS = [("LLMs", "大语言模型"), ("LLM", "大语言模型")]
# gtx 会把 LLM 译成「法学硕士」（LL.M.），先把这类易错缩写原位替换成中文词，
# 译文里 CJK 原样透传；只匹配独立词，不碰 LLaMA 等拼写。


def pregloss(text: str) -> str:
    for a, zh in GLOSS:
        text = re.sub(rf"(?<![A-Za-z]){a}(?![A-Za-z])", zh, text)
    return text


def translate(text: str) -> str | None:
    text = (text or "").strip()
    if not text or is_cjk(text):        # 知乎等中文标题不用译
        return None
    last = "no result"
    q = requests.utils.quote(pregloss(text))
    for attempt in range(2):            # gtx 首试 + 失败重试 1 次
        try:
            r = get(f"https://translate.googleapis.com/translate_a/single"
                    f"?client=gtx&sl=en&tl=zh-CN&dt=t&q={q}",
                    tries=1, timeout=TRANS_TIMEOUT)
            out = "".join(s[0] for s in (r.json()[0] or []) if s and s[0]).strip()
            if CJK_TOK.search(out):     # 无中文=回显（BBB 式符号标题），算失败
                return out
            last = "gtx 返回原文（无中文）"
            break                       # 回显重试也没意义，直接走兜底
        except Exception as e:
            last = f"gtx {type(e).__name__}"
        time.sleep(0.8)
    try:                                # 兜底 MyMemory
        r = get("https://api.mymemory.translated.net/get"
                f"?q={q}&langpair=en%7Czh-CN", tries=1, timeout=TRANS_TIMEOUT)
        out = ((r.json().get("responseData") or {}).get("translatedText") or "").strip()
        if CJK_TOK.search(out):
            return out
        last = "mymemory 返回原文（无中文）"
    except Exception as e:
        last = f"mymemory {type(e).__name__}"
    print(f"  translate 缺 zh: {last} ← {text[:60]}", file=sys.stderr)
    return None


def translate_items(items: list[dict], use_desc: bool = False) -> tuple[int, int]:
    """给 items 补 zh 字段。use_desc=True（gh_trending）时译 desc、title 不译
    （title=仓库专有名词）；否则译 title。返回 (补中数, 跳过数=无目标或已是中文)。"""
    done = skipped = 0
    for it in items:
        target = (it.get("desc") or "") if use_desc else (it.get("title") or "")
        if not target or is_cjk(target):
            skipped += 1
            continue
        zh = translate(target)
        if zh:
            it["zh"] = zh
            done += 1
        time.sleep(0.35)                # 逐条串行 + 小间隔，避免免费端点限流
    return done, skipped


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
        it = {
            "title": repo,
            "url": f"https://github.com{m.group(1)}",
            "meta": " · ".join(bits),
            "ts": day(now),
        }
        if d:
            it["desc"] = d   # 描述全文；本源译 desc 不译 title（glorysdj 2026-12-31）
        items.append(it)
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
        it = {
            "title": title,
            "url": link,
            "meta": (f"by {author}" if author else ""),
            "ts": iso(pub) if pub else "",
        }
        if desc:
            it["desc"] = desc  # 产品名是专有名词不译，译描述（glorysdj 2026-12-31 追加）
        rows.append((pub, it))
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


def load_x_cookies() -> tuple[str, str] | None:
    """读 X 小号 cookie（auth_token+ct0）。缺失/任一为空 → None（走占位）。"""
    path = os.environ.get("HANGSHI_X_COOKIES") or X_COOKIE_DEFAULT
    try:
        j = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    except Exception:
        return None
    at = str(j.get("auth_token") or "").strip()
    ct0 = str(j.get("ct0") or "").strip()
    return (at, ct0) if at and ct0 else None


def x_placeholder(why: str = "") -> dict:
    """x_hot 兜底占位：文案与历史一致；why 非空时标 blocked 说明中断原因。"""
    d = {"items": [], "status": "unavailable", "note": X_PLACEHOLDER_NOTE}
    if why:
        d["status"] = "blocked"
        d["note"] = f"{X_PLACEHOLDER_NOTE}；本次 twikit 采集中断：{why[:200]}"
    return d


def import_twikit_client():
    """导入 twikit.Client。python -I（isolated）屏蔽 user-site，兜底 addsitedir。"""
    try:
        from twikit import Client
    except ImportError:
        import site
        cand = (pathlib.Path.home() / ".local" / "lib"
                / f"python{sys.version_info[0]}.{sys.version_info[1]}" / "site-packages")
        if cand.is_dir():
            s = str(cand)
            site.addsitedir(s)
            # addsitedir 只把 user-site 追加到 sys.path 末尾；前置到最前，
            # 与正常（非 -I）解析顺序一致，否则 conda 等老版 typing_extensions
            # 会遮蔽 ~/.local 的新版，twikit 依赖链（httpx/anyio）会 ImportError
            if s in sys.path:
                sys.path.remove(s)
            sys.path.insert(0, s)
        from twikit import Client
    return Client


def _pick_proxy() -> str | None:
    """本机同时配了大小写两个 Intel 代理且表现不同（913 对 httpx 不稳、911 通）：
    逐个探测，选真正连得上 x.com 的；都没配则直连。"""
    cands, seen = [], set()
    for k in ("https_proxy", "HTTPS_PROXY", "http_proxy", "HTTP_PROXY"):
        v = os.environ.get(k, "").strip()
        if v and v not in seen:
            seen.add(v)
            cands.append(v)
    if not cands:
        return None
    import httpx
    for p in cands:
        try:
            httpx.get("https://x.com/", proxy=p, timeout=12.0,
                      headers={"User-Agent": UA})
            return p
        except Exception:
            continue
    return cands[0]  # 探测全挂也按环境首选试，失败由占位兜底


async def _x_collect(at: str, ct0: str,
                     now: datetime.datetime) -> list[dict]:
    Client = import_twikit_client()
    # fork(unclecode/twikit 2.3.3)底层 httpx；httpx 默认 5s 连接超时经代理偏紧，放宽 30s
    client = Client("en-US", proxy=_pick_proxy(), trust_env=True, timeout=30.0)
    client.set_cookies({"auth_token": at, "ct0": ct0})
    cutoff = now - datetime.timedelta(days=WINDOW_DAYS)
    res = await client.search_tweet(X_QUERY, "Latest", count=min(20, X_TARGET))
    seen, rows = set(), []
    for _page in range(3):  # 20/页 × 3 页 ≈ 60 条，去重后凑 X_TARGET
        for t in res:
            tid = getattr(t, "id", None)
            if not tid or tid in seen:
                continue
            seen.add(tid)
            pub = getattr(t, "created_at_datetime", None)
            if pub is not None and pub.tzinfo is None:
                pub = pub.replace(tzinfo=datetime.timezone.utc)
            if pub is not None and pub < cutoff:
                continue
            title = clean(getattr(t, "text", "") or "")[:100]
            if not title:
                continue
            likes = int(getattr(t, "favorite_count", 0) or 0)
            views = int(getattr(t, "view_count", 0) or 0)
            uname = getattr(getattr(t, "user", None), "screen_name", None) or "i"
            bits = [f"♥ {likes:,}"]
            if views:
                bits.append(f"👁 {views:,}")
            rows.append((likes + views, {
                "title": title,
                "url": f"https://x.com/{uname}/status/{tid}",
                "meta": f"@{uname} · " + " · ".join(bits),
                "ts": iso(pub) if pub else day(now),
            }))
        if len(rows) >= X_TARGET or not getattr(res, "next_cursor", None):
            break
        res = await res.next()
    rows.sort(key=lambda r: r[0], reverse=True)
    return [r[1] for r in rows[:X_TOP]]


def src_x_hot(now: datetime.datetime) -> dict:
    cookies = load_x_cookies()
    if not cookies:
        return x_placeholder()  # 无 cookie：与旧版占位输出逐字一致
    at, ct0 = cookies
    try:
        items = asyncio.run(_x_collect(at, ct0, now))
    except Exception as e:
        return x_placeholder(f"{type(e).__name__}: {str(e)[:120]}")
    if not items:
        return x_placeholder("twikit 搜索窗口内无结果")
    return {"items": items,
            "note": (f"经 twikit 小号搜索采集（“{X_QUERY}”，"
                     f"近 {WINDOW_DAYS} 天去重后按赞+浏览排序 Top{X_TOP}）")}


SOURCES = [
    ("hn", "HN 热榜", src_hn),
    ("gh_trending", "GitHub Trending", src_gh_trending),
    ("producthunt", "Product Hunt", src_producthunt),
    ("reddit", "Reddit", src_reddit),
    ("zhihu", "知乎热榜", src_zhihu),
    ("x_hot", "X 热点", src_x_hot),
]


# ---- LLM 推理技术热点（glorysdj 2027-01-01）：确定性关键词主题聚合，绝不造结论 --

INFERENCE_THEMES = [
    ("推理框架与服务", ["vllm", "sglang", "tensorrt-llm", "text-generation-inference", "tgi",
                  "llama.cpp", "mlc-llm", "inference engine", "inference framework",
                  " serving", "推理框架", "推理引擎", "推理服务", "模型部署", "本地部署",
                  "私有化部署"]),
    # 注：serving 要带前导空格（hay 每段前也有空格），否则 preserving/observing 误命中；
    # 不收裸 quant（finance "quantamental" 误命中），quantized/quantization 走 quantiz
    ("量化与压缩", ["quantiz", "awq", "gptq", "gguf", "int4", "int8", "fp8", "fp4",
                "distill", "prun", "compress", "量化", "蒸馏", "剪枝", "压缩", "稀疏化"]),
    ("缓存与长上下文", ["kv cache", "kvcache", "kv", "pagedattention", "prompt cach", "prefix cach",
                   "attention", "long context", "context window", "长上下文", "上下文窗口", "缓存"]),
    ("解码与吞吐", ["speculative", "draft model", "batching", "throughput", "latency",
                "tokens/s", "tokens per second", "ttft", "投机解码", "批处理", "吞吐",
                "延迟", "加速", "显存", "vram", "offload"]),
    ("MoE 与稀疏专家", ["moe", "mixture-of-experts", "mixture of experts", "sparse expert",
                   "expert routing", "混合专家", "稀疏专家"]),
    ("其它推理相关", ["inference", "推理"]),
]

# 非 LLM 语境的 "inference"（type/statistical inference 等），且无 LLM 上下文词时整条剔除
INF_NEG = ["type inferenc", "statistical inferenc", "bayesian inferenc",
           "probabilistic inferenc", "logical inferenc", "fuzzy inferenc"]
INF_CTX = ["llm", "model", "gpt", " ai ", "transformer", "token", "deepseek", "qwen",
           "llama", "neural", "moe", "embedding", "chatbot", "agent", "gpu", "大模型"]


def _env_proxy_candidates() -> list[str]:
    """本机大小写两个 Intel 代理并配且各站点表现不同（requests 只认大写那台）：
    返回去重后的候选，供逐台兜底重试（同 x_hot._pick_proxy 的思路）。"""
    cands, seen = [], set()
    for k in ("https_proxy", "HTTPS_PROXY", "http_proxy", "HTTP_PROXY"):
        v = os.environ.get(k, "").strip()
        if v and v not in seen:
            seen.add(v)
            cands.append(v)
    return cands


def get_alt(url: str, **kw):
    """get() + 显式代理逐台兜底（如 arXiv 走大写那台 504、913 那台 200）。
    全挂时抛 RuntimeError（调用方自行静默跳过）。"""
    try:
        return get(url, **kw)
    except Exception as e0:
        for p in _env_proxy_candidates():
            try:
                r = requests.get(url, headers={"User-Agent": UA},
                                 proxies={"http": p, "https": p},
                                 timeout=kw.get("timeout", TIMEOUT))
                if r.status_code == 200:
                    return r
            except Exception:
                continue
        raise RuntimeError(f"{type(e0).__name__}: {str(e0)[:120]}")


def _inf_extra_items(now: datetime.datetime) -> list[dict]:
    """推理专题补充检索（glorysdj 2027-01-01 口径：看论文/技术/博客的趋势热点）：
    HN 博客新闻 + arXiv 近 7 天论文 + HF daily papers 热榜；外加窄桶「GitHub 本周
    新热仓」兜 LastKV 型（本周创建+stars>300，须命中推理主题词）——论文/博客看不见
    的原生爆点，不是仓库清单。查询串即口径，失败静默跳过。"""
    t0 = int(now.timestamp()) - WINDOW_DAYS * 86400
    out: list[dict] = []
    try:  # HN：近 7 天 inference 相关博客/新闻
        j = get_alt("https://hn.algolia.com/api/v1/search?query=inference&tags=story"
                    f"&numericFilters=created_at_i>{t0},points>40&hitsPerPage=15").json()
        for h in j.get("hits", []):
            if not h.get("title"):
                continue
            url = h.get("url") or f"https://news.ycombinator.com/item?id={h.get('objectID')}"
            out.append({"src": "HN 检索", "title": h["title"], "url": url,
                        "meta": f"▲ {h.get('points') or 0} · {h.get('num_comments') or 0} 评论",
                        "ts": (h.get("created_at") or "")[:10]})
    except Exception:
        pass
    # arXiv：双查询——submittedDate 拿新鲜度、relevance 拿主题显著度，7 天窗内取并集
    q = ('(cat:cs.CL OR cat:cs.LG OR cat:cs.AI) AND (abs:inference OR abs:"KV cache" '
         'OR abs:quantization OR abs:"speculative decoding" OR abs:serving OR abs:decoding)')
    ns = {"a": "http://www.w3.org/2005/Atom"}
    cutoff = (now - datetime.timedelta(days=WINDOW_DAYS)).date().isoformat()
    for sortby, mx in (("submittedDate", 60), ("relevance", 30)):
        try:
            xml = get_alt("https://export.arxiv.org/api/query?search_query="
                          f"{requests.utils.quote(q)}&sortBy={sortby}"
                          "&sortOrder=descending" f"&max_results={mx}").text
            for e in ET.fromstring(xml).findall("a:entry", ns)[:mx]:
                title = clean(e.findtext("a:title", "", ns))
                pub = (e.findtext("a:published", "", ns) or "")[:10]
                if not title or pub < cutoff:
                    continue
                link = next((l.get("href") for l in e.findall("a:link", ns)
                             if l.get("rel") == "alternate"), "")
                summ = clean(e.findtext("a:summary", "", ns))[:120]
                entry = {"src": "arXiv 论文", "title": title, "url": link,
                         "meta": f"arXiv · {pub}", "ts": pub}
                if summ:
                    entry["desc"] = summ
                out.append(entry)
        except Exception:
            continue
    # HF daily papers：社区顶起来的热门论文，按 upvotes 取前 12。
    # 注：本机两台 Intel 代理对 huggingface.co 做 TLS MITM，链缺中间证书，python requests
    # 验不过（curl 走系统 CA 可以）→ 本机静默跳过；CI 直连可通，不构成数据缺口谎报。
    try:
        j = get_alt("https://huggingface.co/api/daily_papers?limit=100").json()
        rows = []
        for p in j:
            paper = p.get("paper") or {}
            title = clean(paper.get("title") or "")
            summ = clean(paper.get("summary") or "")
            hay = f"{title} {summ}".lower()
            if not title or not any(k in hay for k in
                                    ("inference", "serving", "quantiz", "kv cache",
                                     "speculative", "decoding", "attention", "moe",
                                     "llm", "推理")):
                continue
            up = int(paper.get("upvotes") or 0)
            pub = (paper.get("publishedAt") or "")[:10]
            rows.append((up, {"src": "HF 热榜论文", "title": title,
                              "url": f"https://huggingface.co/papers/{paper.get('id')}",
                              "meta": f"HF daily papers · ▲{up}", "ts": pub,
                              "desc": summ[:120]}))
        rows.sort(key=lambda r: r[0], reverse=True)
        out += [r[1] for r in rows[:12]]
    except Exception:
        pass
    # GitHub 本周新热仓（LastKV 型：GitHub 原生爆火但没论文没博客报道，纯论文/博客
    # 口径看不见）——窄桶不是仓库清单：本周创建 + stars>300 的 Top30，按主题词
    # （名称+描述+topics，此桶对短词放宽为子串 kv/moe/llm）过滤，非推理主题丢弃
    d0 = (now - datetime.timedelta(days=WINDOW_DAYS)).date().isoformat()
    loose = [k for _, kws in INFERENCE_THEMES for k in kws] + ["kv", "moe", "llm", "大模型"]
    try:
        j = get_alt("https://api.github.com/search/repositories?q=created:%3E"
                    f"{d0}+stars:%3E300&sort=stars&order=desc&per_page=30").json()
        for r in j.get("items", []):
            hay = (f"{r.get('full_name','')} {r.get('description') or ''} "
                   f"{' '.join(r.get('topics') or [])}").lower()
            if not any(k in hay for k in loose):
                continue
            desc = clean(r.get("description") or "")[:90]
            created = (r.get("created_at") or "")[:10]
            entry = {"src": "GitHub 本周新仓", "title": r.get("full_name") or "",
                     "url": r.get("html_url") or "",
                     "meta": f"⭐ {r.get('stargazers_count') or 0} · 本周新建",
                     "ts": created}
            if desc:
                entry["desc"] = desc
            out.append(entry)
    except Exception:
        pass
    for it in out:  # 补充检索多为英文条目 → 给热点标题补中文
        # GitHub 本周新仓的 title=仓库全名（专有名词，同 gh_trending 口径不译）
        if it.get("src") == "GitHub 本周新仓":
            continue
        if not it.get("zh") and not is_cjk(it.get("title") or ""):
            zh = translate(it["title"])
            if zh:
                it["zh"] = zh
            time.sleep(0.35)
    return out


def build_inference_watch(sources: list[dict],
                          now: datetime.datetime | None = None) -> dict:
    """LLM 推理技术热点分析：①扫六源全部 items（title+desc+meta）按关键词表匹配；
    ②推理专题补充检索（HN/arXiv/HF daily papers，见 _inf_extra_items）。按首个命中
    主题归类、url 去重。词表与查询串即口径，可核对；纯确定性筛选，不做模型式臆测。"""
    themes = {name: [] for name, _ in INFERENCE_THEMES}
    seen, seen_t, total = set(), set(), 0
    pools = [(s["items"], s["name"]) for s in sources]
    cand = [(it, src) for items, src in pools for it in items]
    if now is not None:
        for it in _inf_extra_items(now):
            cand.append((it, it.pop("src", "")))
    for it, src in cand:
        total += 1
        # 前导空格让 " serving" 这类带边界词也能命中段首（title 开头）
        hay = f" {it.get('title','')} {(it.get('desc') or '')} {it.get('meta','')}".lower()
        if any(n in hay for n in INF_NEG) and not any(c in hay for c in INF_CTX):
            continue
        for name, kws in INFERENCE_THEMES:
            if not any(k in hay for k in kws):
                continue
            url, tt = it.get("url") or "", (it.get("title") or "").strip().lower()
            if url not in seen and tt not in seen_t:
                seen.add(url)
                seen_t.add(tt)
                entry = {"src": src, "title": it["title"], "url": url,
                         "meta": it.get("meta", ""), "ts": it.get("ts", "")}
                if it.get("zh"):
                    entry["zh"] = it["zh"]
                if it.get("desc") and not it.get("zh"):
                    entry["desc"] = it["desc"]
                themes[name].append(entry)
            break
    th = [{"name": n, "items": items} for n, items in themes.items() if items]
    count = sum(len(t["items"]) for t in th)
    return {"note": f"口径：六源关键词匹配 + 推理专题补充检索（HN 博客新闻 / arXiv 近 7 天"
                    f"论文 / HF daily papers 热榜 / GitHub 本周新热仓〔本周创建且 stars>300，"
                    f"论文博客看不到的原生爆点〕，共看 {total} 条；查询串见 gen_hot_data.py），"
                    f"命中 {count} 条，按首个命中主题归类、url 去重；纯确定性筛选，无模型臆测",
            "themes": th}


# ---- --x-patch：只经 gh api 补丁远端 main 的 x_hot，不写本地工作区 ----------

def gh_cli() -> str:
    return shutil.which("gh") or os.path.expanduser("~/glorysdj/bin/gh")


def gh_api(args: list[str], body: dict | None = None) -> str:
    cmd = [gh_cli(), "api"] + args
    p = subprocess.run(cmd, capture_output=True, text=True,
                       input=json.dumps(body) if body else None)
    if p.returncode != 0:
        raise RuntimeError(f"gh api {' '.join(args[:3])} 失败: "
                           f"{(p.stderr or p.stdout).strip()[:300]}")
    return p.stdout


def x_patch(dry_run: bool) -> int:
    now = datetime.datetime.now().astimezone()
    try:
        raw = gh_api([f"repos/{GH_REPO}/contents/{HOT_PATH}?ref=main"])
        meta = json.loads(raw)
        sha = meta["sha"]
        data = json.loads(base64.b64decode(meta["content"]))
    except Exception as e:
        print(f"x-patch: 读取远端 {GH_REPO}@main {HOT_PATH} 失败："
              f"{type(e).__name__}: {str(e)[:300]}", file=sys.stderr)
        return 1
    srcs = data.get("sources") or []
    idx = next((i for i, s in enumerate(srcs)
                if s.get("key") == "x_hot"), None)

    if not load_x_cookies():
        print("x-patch: 无可用 cookie（HANGSHI_X_COOKIES/默认文件为空或无效），"
              "安静退出，远端未改动")
        return 0

    col = src_x_hot(now)  # 内部已兜底占位，绝不造假
    items = col.get("items") or []
    if items and "--no-translate" not in sys.argv[1:]:
        done, _ = translate_items(items)   # 推文 title 同样补 zh
        print(f"x-patch: zh 翻译 {done}/{len(items)}")
    status = col.get("status") or ("ok" if items else "blocked")
    name = (srcs[idx].get("name") if idx is not None else "") or "X 热点"
    new_entry = {"key": "x_hot", "name": name, "status": status,
                 "note": col.get("note") or "", "items": items}
    if idx is not None:
        srcs[idx] = new_entry
    else:
        srcs.append(new_entry)
    content = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    print(f"x-patch: x_hot → status={status}，{len(items)} 条")
    if dry_run:
        print("x-patch --dry-run: 跳过 PUT，远端未改动")
        return 0
    try:
        gh_api(["-X", "PUT", f"repos/{GH_REPO}/contents/{HOT_PATH}", "--input", "-"],
               body={"message": "auto: x_hot patch",
                     "content": base64.b64encode(content.encode()).decode(),
                     "sha": sha, "branch": "main"})
    except Exception as e:
        print(f"x-patch: PUT 失败：{type(e).__name__}: {str(e)[:300]}", file=sys.stderr)
        return 1
    print(f"x-patch: 已 PUT {GH_REPO}@main {HOT_PATH}（auto: x_hot patch）")
    return 0


def main() -> None:
    argv = sys.argv[1:]
    if "--x-patch" in argv:
        sys.exit(x_patch(dry_run="--dry-run" in argv))
    do_trans = "--no-translate" not in argv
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

    if do_trans:
        print("zh 翻译（gtx 首选 / MyMemory 兜底，串行 8s+重试 1 次）…")
        for s in sources:
            if s["items"]:
                done, skipped = translate_items(
                    s["items"], use_desc=(s["key"] in ("gh_trending", "producthunt")))
                extra = f"（跳过中文 {skipped}）" if skipped else ""
                print(f"  {s['key']:12s} zh {done}/{len(s['items']) - skipped}{extra}")
    else:
        print("--no-translate：跳过 zh 翻译")

    iw = build_inference_watch(sources, now)
    n_hit = sum(len(t["items"]) for t in iw["themes"])
    print(f"inference_watch: {len(iw['themes'])} 主题 / {n_hit} 条命中"
          + "".join(f" · {t['name']}{len(t['items'])}" for t in iw["themes"]))

    out = {"generated": iso(now), "window_days": WINDOW_DAYS, "sources": sources,
           "inference_watch": iw}
    (DATA / "hot.json").write_text(
        json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    n = len((DATA / "hot.json").read_text().encode())
    ok = sum(1 for s in sources if s["status"] == "ok")
    print(f"hot.json: {len(sources)} 源（ok {ok}），{n / 1024:.0f} KiB")


if __name__ == "__main__":
    main()
