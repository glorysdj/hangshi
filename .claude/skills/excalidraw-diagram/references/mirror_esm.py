#!/usr/bin/env python3
# One-time mirror of jsdelivr /+esm dependency graph into ./esm_local/ with relative-import rewrites.
# Run from references/. Safe to re-run (skips existing files).
import re, sys, os, urllib.request, pathlib

BASE = "https://cdn.jsdelivr.net"
OUT = pathlib.Path(__file__).parent / "esm_local"
PAT = re.compile(r'(?:from|import)\s*"(/npm/[^"]+)"')

def local_path(url_path):  # "/npm/pkg@ver/+esm" -> esm_local/npm/pkg@ver/+esm
    return OUT / url_path.lstrip("/")

def rel(from_file, url_path):
    tgt = local_path(url_path)
    r = os.path.relpath(tgt, from_file.parent)
    return "./" + r if not r.startswith((".", "/")) else r

queue = ["/npm/@excalidraw/excalidraw@0.18.1/+esm"]
seen = set()
while queue:
    p = queue.pop(0)
    if p in seen: continue
    seen.add(p)
    lp = local_path(p)
    lp.parent.mkdir(parents=True, exist_ok=True)
    if lp.exists():
        body = lp.read_text()
    else:
        req = urllib.request.Request(BASE + p, headers={"User-Agent": "curl/8"})
        body = urllib.request.urlopen(req, timeout=120).read().decode("utf-8", "replace")
        print(f"fetch {p} {len(body)}B", flush=True)
    urls = PAT.findall(body)
    for u in urls:
        if u not in seen: queue.append(u)
    body = PAT.sub(lambda m: m.group(0).replace('"' + m.group(1) + '"', '"' + rel(lp, m.group(1)) + '"'), body)
    lp.write_text(body)
print(f"done: {len(seen)} files mirrored to {OUT}")
