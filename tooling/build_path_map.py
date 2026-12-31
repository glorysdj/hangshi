#!/usr/bin/env python3
"""生成 tooling/path_map.json —— frames/agents 每仓的「主入库来源模型目录 HF 路径」。

背景（2026-12-31 发现步/去重改造）：gen_frames_data / gen_agent_data 给每仓条目写
path 字段（= 该仓作为 HF 模型目录入库时的路径 models/org/name；没对应模型的留空），
Trending 未入库候选的在册判断按 repo ∪ path 两层。映射不靠手工维护：本脚本可重跑
（新仓入库、映射过期时跑一次），产物提交进仓，CI 里 gen_* 只读文件、不现查 HF。

口径（glorysdj 2026-12-31 确认）：
  1. 现库里 models.json 有 path 尾段 == org/name（忽略大小写）的条目 → 用该条目 path；
  2. 否则查 HF：huggingface.co/api/models/{org}/{name} 返回 200 → models/{org}/{name}
     （gated 仓也 200）；401/404 = 不存在（HF 匿名对私有/不存在一律 401，实测）→ 留空；
  3. 都没有 → ""（留空，等下次重跑补）。

用法：python3 -I tooling/build_path_map.py
输出：tooling/path_map.json（{repo: path}）
"""
import importlib.util, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent


def load(name):
    spec = importlib.util.spec_from_file_location(name, HERE / f"{name}.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)  # 模块级只定义常量/函数，无网络副作用
    return m


def main():
    repos = sorted(set(load("gen_frames_data").REPOS) | set(load("gen_agent_data").REPOS))
    models = json.loads((ROOT / "web" / "data" / "models.json").read_text())
    by_suffix = {}
    for e in models:
        p = e.get("path") or ""
        if p.startswith("models/") and p.count("/") == 2:
            by_suffix.setdefault(p[7:].lower(), p)
    def probe(repo):
        p = by_suffix.get(repo.lower())
        if p:
            return repo, p, "models.json"
        # curl 走代理对 HF 稳定（discover_new 同款；urllib 在本机代理下 TLS 被重置）
        r = subprocess.run(['curl', '-sL', '--max-time', '30', '-o', '/dev/null',
                            '-w', '%{http_code}', f'https://huggingface.co/api/models/{repo}'],
                           capture_output=True, text=True)
        code = (r.stdout or '').strip()
        # HF 匿名行为（2026-12-31 实测）：存在（含 gated，如 meta-llama/Llama 系）→ 200；
        # 不存在 → 401（HF 对私有/不存在一律 401，不泄露存在性），404 也按不存在。
        if code == '200':
            return repo, f"models/{repo}", "hf"
        if code in ('401', '404', '422'):
            return repo, "", "absent"
        print(f"  warn {repo}: HF 查询 http={code or 'ERR'}", file=sys.stderr)
        return repo, "", "error"
    with ThreadPoolExecutor(max_workers=6) as ex:
        results = list(ex.map(probe, repos))
    out, stat = {}, {}
    for repo, p, src in results:
        out[repo] = p
        stat[src] = stat.get(src, 0) + 1
    (HERE / "path_map.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=1, sort_keys=True) + "\n")
    print(f"wrote {HERE/'path_map.json'}: {len(out)} repos；来源分布 {stat}")
    print(f"留空 {sum(1 for p in out.values() if not p)} 仓"
          "（HF 无同名模型目录；纯 GitHub 引擎正常如此，下次重跑可补）")


if __name__ == "__main__":
    main()
