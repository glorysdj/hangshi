#!/usr/bin/env python3
"""Check every model's official config.json against the archive; re-download
only when the upstream content changed. Mirrors: hf-mirror -> ModelScope.

Run:  python3 -I tooling/update_configs.py [--workers 4]
Exit code 0 = all up to date or refreshed; lists any unreachable models.
"""
import argparse
import concurrent.futures as cf
import hashlib
import json
import pathlib
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAT = ROOT / "categories" / "text-gen"
UA = {"User-Agent": "Mozilla/5.0 (hangshi config-updater; personal use)"}


def fetch(url: str, timeout: int = 60, attempts: int = 3) -> bytes:
    # 本机代理偶发不完整证书链/EOF（2026-12-28 实测间歇 CERTIFICATE_VERIFY_FAILED），重试即过
    for i in range(attempts):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:
            if i == attempts - 1:
                raise
            time.sleep(1 + 2 * i)


def check(entry: dict) -> str:
    if not entry.get("config"):
        return f"SKIP {entry['key']} (no upstream link)"
    d = CAT / entry.get("path", f"models/{entry['key']}")
    cfg = d / "config.json"
    first = not cfg.exists()  # 新入库模型：首次抓取建档
    candidates = [entry["config"]]
    if "hf-mirror.com" in entry["config"] or "huggingface.co" in entry["config"]:
        candidates.append(entry["config"].replace(
            "https://hf-mirror.com/", "https://modelscope.cn/models/"
        ).replace(
            "https://huggingface.co/", "https://modelscope.cn/models/"
        ).replace("/resolve/main/", "/resolve/master/"))
    errors = []
    for url in candidates:
        try:
            body = fetch(url)
            json.loads(body)  # reject HTML error pages
        except Exception as e:  # noqa: BLE001
            errors.append(f"{url} {e!r}")
            continue
        if not first:
            local = cfg.read_bytes()
            if hashlib.sha256(local).hexdigest() == hashlib.sha256(body).hexdigest():
                return f"OK   {entry['key']}"
        d.mkdir(parents=True, exist_ok=True)
        cfg.write_bytes(body)
        return f"{'NEW' if first else 'UPD'}  {entry['key']} <- {url}"
    return f"FAIL {entry['key']}: {' | '.join(errors)}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=10)
    args = ap.parse_args()
    ents = json.loads((CAT / "data" / "manifest.json").read_text())
    results = []
    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        for r in ex.map(check, ents):
            results.append(r)
            if not r.startswith("OK"):
                print(r)
    n = {}
    for r in results:
        n[r.split()[0]] = n.get(r.split()[0], 0) + 1
    print("summary:", n)


if __name__ == "__main__":
    main()
