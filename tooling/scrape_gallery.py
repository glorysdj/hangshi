#!/usr/bin/env python3
"""Scrape Sebastian Raschka's LLM Architecture Gallery.

Source: https://sebastianraschka.com/llm-architecture-gallery/
For every model card, download:
  - full-size architecture figure (webp)  -> models/<key>/architecture.webp
  - official config.json (via HF 直连)    -> models/<key>/config.json
and write data/manifest.json with the index.

Figures are (c) Sebastian Raschka / Ahead of AI — used here for personal study.
Run:  python3 -I tooling/scrape_gallery.py [--page page.html] [--workers 8]
Re-running is cheap: existing non-empty files are skipped.
"""
import argparse
import concurrent.futures as cf
import json
import pathlib
import re
import sys
import time
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import families  # noqa: E402
from discover_new import SKIP, MULTIMODAL_SKIP  # 拦截口径与 org-watch 同源（12-27 非主流线大扫除）

BASE = "https://sebastianraschka.com"
GALLERY = BASE + "/llm-architecture-gallery/"
ROOT = pathlib.Path(__file__).resolve().parent.parent
CAT = ROOT / "categories" / "text-gen"   # this gallery archives text-gen only

UA = {"User-Agent": "Mozilla/5.0 (hangshi arch-scraper; personal use)"}


def fetch(url: str, timeout: int = 90, attempts: int = 3) -> bytes:
    # 本机代理偶发不完整证书链/EOF（2026-12-28 实测间歇 SSL 失败），重试即过
    for i in range(attempts):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception:
            if i == attempts - 1:
                raise
            time.sleep(1 + 2 * i)


def parse(page: str) -> list[dict]:
    """One entry per gallery card: key, label, figure url, HF config url.
    改版（2026-12-27 实测）：旧 data-compare-card-url 锚点已消失；
    改为按 data-zoom-src 图按钮切块，key 取图文件名（与旧 #card- id 一致），
    config 链接取卡体内第一个 HF blob 链接。"""
    marks = [
        m for m in re.finditer(
            r'data-zoom-src="(/llm-architecture-gallery/images/architectures/([^"/]+)\.webp)"',
            page)
        if 'thumbnails/' not in m.group(1)
    ]
    entries = []
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(page)
        block = page[m.start():end]
        key = m.group(2)
        tag_end = page.find('>', m.end())
        tag = page[max(0, m.start() - 300):tag_end]  # zoom-title 在同一 button 标签里
        title = re.search(r'data-zoom-title="([^"]+)"', tag)
        cfg = re.search(r'href="(https://huggingface\.co/[^"]*?/blob/[^"]+\.json)"', block)
        hf_cfg = None
        if cfg:
            # .../blob/... -> HF resolve URL
            mm = re.match(r'https://huggingface\.co/([^"]+)/blob/(main|master)/(.+)', cfg.group(1))
            if mm:
                hf_cfg = f"https://huggingface.co/{mm.group(1)}/resolve/main/{mm.group(3)}"
        fam = families.family(key)
        entries.append({
            "key": key,
            "label": title.group(1) if title else key,
            "family": fam,
            "path": f"models/{fam}/{key}",
            "figure": BASE + m.group(1),
            "config": hf_cfg,
        })
    return entries


def download(entry: dict) -> str:
    d = CAT / entry["path"]
    d.mkdir(parents=True, exist_ok=True)
    done = []
    fig_path = d / "architecture.webp"
    if entry.get("figure") and (not fig_path.exists() or fig_path.stat().st_size == 0):
        # figure:null 的老条目（无画廊图）直接跳过，别 fetch(None)
        fig_path.write_bytes(fetch(entry["figure"]))
        done.append("figure")
    if entry["config"]:
        cfg_path = d / "config.json"
        if not cfg_path.exists() or cfg_path.stat().st_size == 0:
            # HF 直连 first, then ModelScope (same org/name, master branch)
            ms = entry["config"].replace(
                "https://huggingface.co/", "https://modelscope.cn/models/"
            ).replace("/resolve/main/", "/resolve/master/")
            errors = []
            for url in (entry["config"], ms):
                try:
                    body = fetch(url)
                    json.loads(body)  # mirrors may serve an HTML error page
                    cfg_path.write_bytes(body)
                    done.append("config")
                    break
                except Exception as e:  # noqa: BLE001 — mirror may not have this repo
                    errors.append(url + " -> " + repr(e))
            if errors and "config" not in done:
                (d / "config-fetch-error.txt").write_text("\n".join(errors))
    return f"{entry['key']}: {','.join(done) or 'skip'}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--page", help="path to a saved copy of the gallery HTML")
    ap.add_argument("--workers", type=int, default=8)
    args = ap.parse_args()

    if args.page:
        page = pathlib.Path(args.page).read_text()
    else:
        for attempt in range(3):  # 大页偶发分块中断（11-27 实测 hf-mirror 超时崩链），重试兜底
            try:
                page = fetch(GALLERY).decode("utf-8")
                break
            except Exception as e:  # noqa: BLE001
                if attempt == 2:
                    raise
                print(f"gallery fetch retry {attempt + 1}/3: {e!r}", file=sys.stderr)
        cache = ROOT / ".cache"
        cache.mkdir(exist_ok=True)
        (cache / "gallery.html").write_text(page)

    entries = parse(page)
    print(f"parsed {len(entries)} architecture cards")
    (CAT / "data").mkdir(exist_ok=True)
    mfp = CAT / "data" / "manifest.json"

    def labnorm(s: str) -> str:
        return re.sub(r"\s+", " ", s.strip().lower())

    def junk(e: dict) -> bool:
        # 非主流/特化线拦截：口径与 discover_new 同源（glorysdj 12-27 "非主流text-gen模型线都不收"）
        hay = f"{e['key']} {e['label']} {e['family']}"
        return bool(SKIP.search(hay)) or bool(MULTIMODAL_SKIP.search(hay))

    if mfp.exists():  # keep manually-added entries not present in the gallery
        old = json.loads(mfp.read_text())
        oldby = {e["key"]: e for e in old}
        # 画廊图文件名会漂移（glm-5-2 ↔ glm-5.2、infix-v1-209b-a14b ↔ infix-v1，12-28 实测）：
        # 只按 key 精确匹配会重复入库，label 规范化匹配兜底、命中则回写旧键。
        bylab: dict[str, dict] = {}
        for e in old:  # 同名重复优先保带 date 的旧条目
            k = labnorm(e["label"])
            if k not in bylab or (e.get("date") and not bylab[k].get("date")):
                bylab[k] = e
        fresh = []
        for e in entries:
            o = oldby.get(e["key"]) or bylab.get(labnorm(e["label"]))
            if o:
                e["key"] = o["key"]  # 回写旧键：目录/统计不搬家
                e["family"] = o["family"]
                e["path"] = o["path"]
                if "stats" in o:
                    e["stats"] = o["stats"]  # 保住旧热度统计，fill_stats 429 时不丢历史
                if o.get("config"):  # 人工挑的镜像直链优先（卡上 HF blob 链常指向 gated/不存在的仓，12-28 hy4-1-flash 教训）
                    e["config"] = o["config"]
                if o.get("date"):  # 人工/回填的发布日期同样回写（12-28 实测：只带 stats 会丢 date）
                    e["date"] = o["date"]
                    if o.get("dateSource"):
                        e["dateSource"] = o["dateSource"]
                fresh.append(e)
            elif not junk(e):  # 新卡也过 SKIP 关：防大扫除摘掉的线借画廊文件名回潮
                fresh.append(e)
            else:
                print(f"skip 非主流线新卡: {e['key']} ({e['label']})")
        entries = fresh
        gallery_keys = {e["key"] for e in entries}
        claimed = {labnorm(e["label"]) for e in entries}
        entries += [e for e in old
                    if e["key"] not in gallery_keys and labnorm(e["label"]) not in claimed]
    mfp.write_text(json.dumps(entries, indent=2, ensure_ascii=False))

    fails = 0
    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(download, e): e for e in entries}
        for n, fut in enumerate(cf.as_completed(futs), 1):
            try:
                print(f"[{n}/{len(entries)}] {fut.result()}")
            except Exception as e:  # noqa: BLE001
                fails += 1
                print(f"[{n}/{len(entries)}] FAIL {futs[fut]['key']}: {e}", file=sys.stderr)
    print(f"done, {fails} failures")


if __name__ == "__main__":
    main()
