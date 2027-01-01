#!/usr/bin/env python3
"""Check every model's official config.json against the archive; re-download
only when the upstream content changed. HF 直连 first, ModelScope fallback.

扫描所有带 data/manifest.json 的分类（text-gen/stt/tts/omni/...），与
tech_watch.py 的 categories/** 口径对齐——只盯 text-gen 会让 stt/tts 的
config 烂在仓库里没人管（2027-01-01 雷达① 抓到 22 个非 JSON 的教训）。

防呆（2027-01-01，雷达① 数据修复，glorysdj item36）：
  - 写盘前 JSON 校验：json.loads 成功且顶层是 dict 才写；失败则不写盘、
    stderr 记录、继续不崩。历史上抓取不跟 HF resolve 的 3xx，把
    "Temporary Redirect..." 文案当文件存了盘（21 个）。
  - 抓取跟随 HF resolve 3xx：urllib 默认 opener 自带 HTTPRedirectHandler
    （等价 curl -L），坏镜像给 200+HTML 文案则由 JSON 校验兜住。
  - gated/401/403/451 明确识别为 GATED：不写垃圾、绝不覆盖已有有效旧
    文件、进报告。已登记进 tooling/gated_models.json 的仓直接跳过不再抓。
  - 自检：--self-test 用合成 fixture 证明坏响应不落盘（不碰仓库数据）。

Run:  python3 -I tooling/update_configs.py [--workers 10] [--cat text-gen]...
Exit code 0 = 扫描完成；OK/NEW/UPD/SKIP/GATED/FAIL 汇总打印，问题行进 stderr。
"""
import argparse
import concurrent.futures as cf
import hashlib
import json
import pathlib
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
CATS = ROOT / "categories"
GATED_LIST = ROOT / "tooling" / "gated_models.json"
UA = {"User-Agent": "Mozilla/5.0 (hangshi config-updater; personal use)"}

# HF/ModelScope 对 gated/法办仓的状态码：拿不到内容不是我们的错，别当 FAIL 刷屏。
GATED_CODES = (401, 403, 451)


def load_gated() -> tuple[set, set]:
    """读 tooling/gated_models.json（缺文件 = 空名单）。返回 (repo 集合, (分类,key) 集合)。"""
    repos, pairs = set(), set()
    if not GATED_LIST.exists():
        return repos, pairs
    try:
        doc = json.loads(GATED_LIST.read_text())
    except Exception as e:  # noqa: BLE001
        print(f"WARN: gated 清单解析失败 {GATED_LIST}: {e!r}", file=sys.stderr)
        return repos, pairs
    for r in doc.get("repos", []):
        if r.get("repo"):
            repos.add(r["repo"])
        if r.get("category") and r.get("key"):
            pairs.add((r["category"], r["key"]))
    return repos, pairs


def repo_from_config(url: str) -> str:
    """从 config 直链取 org/name：.../<org>/<name>/resolve/(main|master)/config.json。"""
    segs = [s for s in url.split("/")[3:] if s]  # 去掉 scheme+host
    if segs[:1] == ["models"]:  # modelscope.cn/models/org/name/resolve/...
        segs = segs[1:]
    try:
        i = segs.index("resolve")
        return "/".join(segs[max(0, i - 2):i])
    except ValueError:
        return ""


def _curl(url: str, timeout: int, noproxy: bool) -> bytes:
    """curl -L 兜底：环境代理走不通时 --noproxy 直连再试（双模式）。
    -w 把 http_code 打在 body 最后一行，4xx/5xx 统一转成 HTTPError 供上层识别 gated。"""
    import subprocess
    cmd = ["curl", "-sL", "--max-time", str(timeout), "-w", "\n%{http_code}", url]
    if noproxy:
        cmd = ["curl", "-sL", "--noproxy", "*", "--max-time", str(timeout), "-w", "\n%{http_code}", url]
    out = subprocess.run(cmd, capture_output=True, timeout=timeout + 15).stdout
    head, _, code = out.rpartition(b"\n")
    status = int(code) if code.strip().isdigit() else 0
    if status and not 200 <= status < 300:
        raise urllib.error.HTTPError(url, status, f"curl status {status}", {}, None)
    return head


def fetch(url: str, timeout: int = 60, attempts: int = 3) -> bytes:
    # urllib 默认 opener 自带 HTTPRedirectHandler，自动跟 301/302/303/307/308
    # （等价 curl -L）；HF resolve 必发 307 → /api/resolve-cache/，跟定它。
    # 本机代理偶发不完整证书链/EOF（2026-12-28 实测间歇 CERTIFICATE_VERIFY_FAILED），
    # 重试即过；仍挂则 curl 双模式兜底（环境代理 → --noproxy 直连，2027-01-01 RTX-04 实测）。
    last = None
    for i in range(attempts):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError:
            raise  # 4xx/5xx 是确定性结论，重试无意义
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1 + 2 * i)
    for noproxy in (False, True):
        try:
            return _curl(url, timeout, noproxy)
        except urllib.error.HTTPError:
            raise
        except Exception as e:  # noqa: BLE001
            last = e
    raise last


def parse_config(body: bytes):
    """校验响应体：必须 JSON 且顶层 dict，否则 None（防重定向/HTML 文案落盘）。"""
    try:
        obj = json.loads(body)
    except Exception:
        return None
    return obj if isinstance(obj, dict) else None


def check(entry: dict, cat_dir: pathlib.Path, gated: tuple) -> str:
    key = entry["key"]
    gated_repos, gated_pairs = gated
    if not entry.get("config"):
        return f"SKIP {key} (no upstream link)"
    cat = cat_dir.name
    if (cat, key) in gated_pairs or repo_from_config(entry["config"]) in gated_repos:
        return f"GATED {key} (已登记 tooling/gated_models.json，不抓)"
    d = cat_dir / entry.get("path", f"models/{key}")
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
    gated_hits = []
    for url in candidates:
        try:
            body = fetch(url)
        except urllib.error.HTTPError as e:
            if e.code in GATED_CODES:
                gated_hits.append(f"{url} -> {e.code}")
            else:
                errors.append(f"{url} {e!r}")
            continue
        except Exception as e:  # noqa: BLE001
            errors.append(f"{url} {e!r}")
            continue
        if parse_config(body) is None:
            head = " ".join(body[:80].decode("utf-8", "replace").split())
            errors.append(f"{url} -> 非 JSON/顶层非 dict（body: {head!r}）")
            continue
        if not first:
            local = cfg.read_bytes()
            if hashlib.sha256(local).hexdigest() == hashlib.sha256(body).hexdigest():
                return f"OK   {key}"
        d.mkdir(parents=True, exist_ok=True)
        cfg.write_bytes(body)  # 只有过了 parse_config 的 body 才会走到这里
        return f"{'NEW' if first else 'UPD'}  {key} <- {url}"
    if gated_hits and not errors:
        print(f"GATED {key}: {' | '.join(gated_hits)}（不写盘；确认 gated 可登记 tooling/gated_models.json）",
              file=sys.stderr)
        return f"GATED {key}: {' | '.join(gated_hits)}"
    print(f"FAIL {key}: {' | '.join(errors + gated_hits)}", file=sys.stderr)
    return f"FAIL {key}: {' | '.join(errors + gated_hits)}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--workers", type=int, default=10)
    ap.add_argument("--cat", action="append", default=[],
                    help="只跑指定分类（可多次；默认扫全部带 manifest 的分类）")
    ap.add_argument("--self-test", action="store_true",
                    help="合成 fixture 自检防呆（不碰仓库数据）")
    args = ap.parse_args()

    if args.self_test:
        sys.exit(self_test())

    manifests = sorted(CATS.glob("*/data/manifest.json"))
    if args.cat:
        manifests = [m for m in manifests if m.parts[-3] in args.cat]
    gated = load_gated()
    results = []
    jobs = []
    for mf in manifests:
        cat_dir = mf.parents[1]
        for e in json.loads(mf.read_text()):
            jobs.append((e, cat_dir))
    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = [ex.submit(check, e, cd, gated) for e, cd in jobs]
        for f in cf.as_completed(futs):
            results.append(f.result())
    for r in sorted(results):
        if not r.startswith("OK"):
            print(r)
    n = {}
    for r in results:
        n[r.split()[0]] = n.get(r.split()[0], 0) + 1
    print("summary:", n)


def self_test() -> int:
    """防呆自测：假重定向文案/顶层非 dict/gated 401 都不许落盘、不许覆盖旧文件。"""
    import tempfile
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="update_configs_selftest_"))
    cat = tmp / "text-gen"
    (cat / "data").mkdir(parents=True)
    ok_body = json.dumps({"model_type": "fixture"}).encode()
    real_fetch = fetch

    cases = [
        # (名字, fetch 替身, 预期结果前缀)
        ("redirect-text", lambda url: b"Temporary Redirect. Redirecting to /api/resolve-cache/...", "FAIL"),
        ("list-json", lambda url: b'["not", "a", "dict"]', "FAIL"),
        ("http-401", None, "GATED"),
    ]
    fails = 0
    for name, fake, want in cases:
        d = cat / "models" / name
        entry = {"key": name, "path": f"models/{name}", "config": "https://example.com/x/resolve/main/config.json"}
        if name == "http-401":
            # 预放一份有效旧文件：gated 绝不能覆盖它
            d.mkdir(parents=True)
            (d / "config.json").write_bytes(ok_body)

            def fake401(url):
                raise urllib.error.HTTPError(url, 401, "Unauthorized", {}, None)
            fake = fake401
        globals()["fetch"] = fake
        try:
            r = check(entry, cat, (set(), set()))
        finally:
            globals()["fetch"] = real_fetch
        got = r.split()[0]
        landed = (d / "config.json").exists()
        want_landed = name == "http-401"  # 旧有效文件必须还在且没被动
        if want_landed:
            ok = got == want and landed and (d / "config.json").read_bytes() == ok_body
        else:
            ok = got == want and not landed
        print(f"  {'PASS' if ok else 'FAIL'}: {name} -> {r!r} 落盘={landed}")
        if not ok:
            fails += 1
    # 正常 dict 必须能落盘（证明校验没把好东西也拦了）
    globals()["fetch"] = lambda url: ok_body
    try:
        r = check({"key": "good", "path": "models/good",
                   "config": "https://example.com/x/resolve/main/config.json"}, cat, (set(), set()))
    finally:
        globals()["fetch"] = real_fetch
    good_dir = cat / "models" / "good"
    ok = r.startswith("NEW") and (good_dir / "config.json").exists()
    print(f"  {'PASS' if ok else 'FAIL'}: good-dict -> {r!r} 落盘={(good_dir / 'config.json').exists()}")
    if not ok:
        fails += 1
    if fails:
        print(f"SELF-TEST FAIL: {fails} 例不合格")
        return 1
    print("SELF-TEST PASS: 重定向文案/非 dict/gated401 均不落盘，旧有效文件未被覆盖，正常 dict 正常落盘")
    return 0


if __name__ == "__main__":
    main()
