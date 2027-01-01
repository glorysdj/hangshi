#!/usr/bin/env python3
"""推理技术雷达①：config 指纹异常检测（tech fingerprint watch）。

扫描 categories/** 里归档的全部 config.json，提取 key 路径与架构枚举值，
与基线词典 tooling/tech_lexicon.json 做 diff，输出 markdown 报告到 stdout
（CI 把报告写进 $GITHUB_STEP_SUMMARY）。本脚本只读不写数据：不改 web/**、
不改 categories/**，--build-lexicon 时只重写词典文件本身。

Run:
  python3 -I tooling/tech_watch.py                      # 扫描全 catalog vs 词典
  python3 -I tooling/tech_watch.py --config A.json --config B.json
                                                        # 只扫指定 config（给 discover 新候选用）
  python3 -I tooling/tech_watch.py --build-lexicon      # 用现有 catalog 重建基线词典（人工 review 后提交）
  python3 -I tooling/tech_watch.py --self-test          # 合成 fixture 自检（不读不改仓库词典）

词典缺失时扫描自动先在内存里 build 一份（不落盘；落盘只在 --build-lexicon）。
Exit: 0 = 扫描完成（即使有 unknown，CI 靠 step summary 报警）；
      非 0 = 脚本自身出错，或 --fail-on-unknown 且有 unknown。
"""
import argparse
import json
import pathlib
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAT = ROOT / "categories"
LEXICON = ROOT / "tooling" / "tech_lexicon.json"
GATED = ROOT / "tooling" / "gated_models.json"


def gated_dirs() -> set:
    """tooling/gated_models.json 登记的仓目录（相对 CAT）。这些仓的 config
    拿不到（HF gated 401/403/451），扫描按清单跳过，不算 unparseable。"""
    out = set()
    if not GATED.exists():
        return out
    try:
        doc = json.loads(GATED.read_text())
    except Exception:
        return out
    for r in doc.get("repos", []):
        if r.get("category") and r.get("path"):
            out.add(f"{r['category']}/{r['path']}")
    return out


def is_gated(f: pathlib.Path, gdirs: set) -> bool:
    try:
        rel = f.parent.relative_to(CAT)
    except ValueError:
        return False
    return str(rel) in gdirs

# 单文件里 dict 子键多于这个数就 wildcard 折叠（id2label / quantized_layers 这类
# 按层名/索引展开的万级 map，逐键入库会淹死词典）：只采样前 3 个子树，子键归一为 "*"。
WILD = 25

# HF/diffusers 通用元数据：不是架构指纹，永不进报告（词典 ignore 名单）。
IGNORE_KEYS = {
    "_name_or_path", "name_or_path",
    "transformers_version", "_diffusers_version",
    "torch_dtype", "dtype",
    "auto_map",
    "_attn_implementation", "attn_implementation", "_attn_implementation_autoset",
    "return_dict", "problem_type", "num_labels", "pretraining_tp",
    "tokenizer_class", "tokenizer_model", "tokenizer_json_file",
}
# 子树整体跳过：值是标签文案 / token 串，无架构含义，且动辄上万键。
OPAQUE_KEYS = {"id2label", "label2id", "vocab", "additional_special_tokens"}
# leaf 以 *_token_id 结尾的（bos/eos/pad/unk/...）一律忽略。

# 哪些 leaf 的字符串值算「架构枚举值」：新值 = 新算法/新格式的信号。
VALUE_LEAVES = {
    "architectures", "_class_name", "model_type", "quant_method", "quant_algo",
    "act", "act_fn", "hidden_act", "activation", "activation_fn",
    "activation_function", "block_type", "type", "types",
}
VALUE_SUFFIXES = ("_type", "_types", "_act", "_activation", "_mode",
                  "_method", "_format", "_implementation", "_algo")


def _ignored(leaf: str) -> bool:
    return leaf.lower() in IGNORE_KEYS or leaf.lower().endswith("_token_id")


def _tracked_value_leaf(leaf: str) -> bool:
    l = leaf.lower()
    return l in VALUE_LEAVES or any(l.endswith(s) for s in VALUE_SUFFIXES)


def _interesting_value(v) -> bool:
    return isinstance(v, str) and 0 < len(v) <= 80 and "/" not in v


def walk(obj, path, keys, vals):
    """递归提取 key 路径（小写归一）与枚举值。keys: {lpath: {count, show, repos}},
    vals: {lpath: {value: {count, repos}}}。"""
    if isinstance(obj, dict):
        items = list(obj.items())
        # 按层名/索引展开的大 map（键 60% 以上含数字，如 model.layers.47.q_proj、
        # id2label 的纯数字键）才 wildcard 采样；普通 config 段（几十个单词键）不折叠。
        if len(items) > WILD and sum(1 for k, _ in items if any(c.isdigit() for c in k)) >= 0.6 * len(items):
            for k, v in sorted(items, key=lambda kv: str(kv[0]))[:3]:
                if _ignored(k) or k.lower() in OPAQUE_KEYS:
                    continue
                cp = f"{path}.*" if path else "*"
                lp = cp.lower()
                e = keys.setdefault(lp, {"count": 0, "show": cp, "repos": set()})
                e["count"] += 1
                e["repos"].add(CUR_REPO[0])
                walk(v, cp, keys, vals)
            return
        for k, v in items:
            if _ignored(k) or k.lower() in OPAQUE_KEYS:
                continue
            lp = (f"{path}.{k}" if path else k).lower()
            e = keys.setdefault(lp, {"count": 0, "show": (path + "." + k) if path else k, "repos": set()})
            e["count"] += 1
            e["repos"].add(CUR_REPO[0])
            if isinstance(v, str) and _tracked_value_leaf(k) and _interesting_value(v):
                ve = vals.setdefault(lp, {}).setdefault(v, {"count": 0, "repos": set()})
                ve["count"] += 1
                ve["repos"].add(CUR_REPO[0])
            walk(v, (path + "." + k) if path else k, keys, vals)
    elif isinstance(obj, list):
        dicts = [x for x in obj if isinstance(x, dict)]
        sample = dicts[:3] if len(dicts) > WILD else dicts
        for x in sample:
            walk(x, path + "[]", keys, vals)
        if path and _tracked_value_leaf(path.split(".")[-1]):
            for x in obj:
                if _interesting_value(x):
                    lp = path.lower()
                    ve = vals.setdefault(lp, {}).setdefault(x, {"count": 0, "repos": set()})
                    ve["count"] += 1
                    ve["repos"].add(CUR_REPO[0])


# 当前文件所属仓（walk 时打标用），避免把 repo 参数穿满整条递归。
CUR_REPO = [""]


def repo_label(p: pathlib.Path) -> str:
    try:
        rel = p.relative_to(CAT)
    except ValueError:  # --config 传进来的 catalog 外文件（discover 候选/fixture）
        return p.parent.name or str(p.parent)
    parts = [x for x in rel.parts[:-1] if x != "models"]
    return "/".join(parts) or str(rel.parent)


def collect(files):
    """返回 (keys, vals, parse_fail, n_ok, gated_skipped)。gated 清单里的仓按登记跳过。"""
    keys, vals, fails, n_ok, skipped = {}, {}, [], 0, []
    gdirs = gated_dirs()
    for f in files:
        if is_gated(f, gdirs):
            skipped.append(f)
            continue
        try:
            cfg = json.loads(f.read_text())
        except Exception as e:
            fails.append((f, " ".join(f.read_text(errors="replace").split())[:60]))
            continue
        n_ok += 1
        CUR_REPO[0] = repo_label(f)
        walk(cfg, "", keys, vals)
    return keys, vals, fails, n_ok, skipped


def build_lexicon(files) -> dict:
    keys, vals, fails, n_ok, skipped = collect(files)
    return {
        "version": 1,
        "config_files": n_ok,
        "unparseable": [str(f.relative_to(ROOT)) for f, _ in fails],
        "gated_skipped": [str(f.relative_to(ROOT)) for f in skipped],
        "ignore_keys": sorted(IGNORE_KEYS),
        "keys": sorted(keys),
        "values": {k: sorted(vs) for k, vs in sorted(vals.items())},
    }


def scan(files, lex: dict) -> str:
    keys, vals, fails, n_ok, skipped = collect(files)
    known_keys = set(lex["keys"])
    known_vals = {k: set(vs) for k, vs in lex["values"].items()}
    new_keys = {k: e for k, e in keys.items() if k not in known_keys}
    new_vals = {}  # lpath -> {value: entry}
    for lp, vs in vals.items():
        kv = known_vals.get(lp, set())
        unk = {v: e for v, e in vs.items() if v not in kv}
        if unk:
            new_vals[lp] = unk

    def repos(rs, cap=6):
        s = sorted(rs)
        return ", ".join(s[:cap]) + (f" …共{len(s)}仓" if len(s) > cap else "")

    L = [f"# 推理技术雷达① config 指纹",
         f"扫描 {n_ok} 个 config（词典 {len(known_keys)} key / "
         f"{sum(len(v) for v in known_vals.values())} 已知值）", ""]
    L.append(f"## 新 key（词典未见）：{len(new_keys)}")
    for k in sorted(new_keys, key=lambda k: (-new_keys[k]["count"], k)):
        e = new_keys[k]
        L.append(f"- `{e['show']}` ×{e['count']}　仓: {repos(e['repos'])}")
    L.append("")
    L.append(f"## 新值（枚举轴出现未见取值）：{sum(len(v) for v in new_vals.values())}")
    for lp in sorted(new_vals):
        axis = " ⚠ 已知机制出现新取值" if lp in known_vals else ""
        for v in sorted(new_vals[lp], key=lambda v: (-new_vals[lp][v]["count"], v)):
            e = new_vals[lp][v]
            L.append(f"- `{lex_show(lp)}` = `{v}` ×{e['count']}　仓: {repos(e['repos'])}{axis}")
    L.append("")
    L.append("## 可疑组合（同一仓同时出现新 key 与新值）")
    # 按仓聚合同时命中两边的发现：新 key 配新枚举值多半就是新架构落地。
    per_repo = {}
    for k, e in new_keys.items():
        for r in e["repos"]:
            per_repo.setdefault(r, {"keys": set(), "vals": set()})["keys"].add(k)
    for lp, vs in new_vals.items():
        for v, e in vs.items():
            for r in e["repos"]:
                per_repo.setdefault(r, {"keys": set(), "vals": set()})["vals"].add(f"{lp}={v}")
    combo = {r: d for r, d in per_repo.items() if d["keys"] and d["vals"]}
    if combo:
        for r in sorted(combo):
            d = combo[r]
            L.append(f"- **{r}**：新 key {sorted(d['keys'])} ＋ 新值 {sorted(d['vals'])}")
    else:
        L.append("- （无）")
    L.append("")
    if skipped:
        L.append(f"## 已登记 gated（按 tooling/gated_models.json 跳过，不算数据质量）：{len(skipped)}")
        for f in sorted(skipped, key=lambda x: str(x)):
            try:
                name = str(f.relative_to(ROOT))
            except ValueError:
                name = str(f)
            L.append(f"- `{name}`")
    if fails:
        L.append(f"## 无法解析的 config（数据质量，非指纹异常）：{len(fails)}")
        for f, why in sorted(fails, key=lambda x: str(x[0])):
            try:
                name = str(f.relative_to(ROOT))
            except ValueError:
                name = str(f)
            L.append(f"- `{name}`：{why}")
    unknown = len(new_keys) + sum(len(v) for v in new_vals.values())
    return "\n".join(L), unknown


def lex_show(lpath: str) -> str:
    return lpath  # 词典存小写；显示用小写即可（config key 本身几乎全小写）


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--build-lexicon", action="store_true", help="重建 tooling/tech_lexicon.json 基线")
    ap.add_argument("--config", action="append", default=[], help="只扫指定 config.json（可多次；给 discover 新候选用）")
    ap.add_argument("--lexicon", default=str(LEXICON), help="词典路径（默认 tooling/tech_lexicon.json）")
    ap.add_argument("--fail-on-unknown", action="store_true", help="有 unknown 时 exit 1")
    ap.add_argument("--self-test", action="store_true", help="合成 fixture 自检")
    args = ap.parse_args()

    if args.self_test:
        return self_test()

    if args.build_lexicon:
        lex = build_lexicon(sorted(CAT.rglob("config.json")))
        LEXICON.write_text(json.dumps(lex, indent=1, ensure_ascii=False) + "\n")
        print(f"lexicon: {len(lex['keys'])} keys, {sum(len(v) for v in lex['values'].values())} values "
              f"from {lex['config_files']} configs -> {LEXICON.relative_to(ROOT)}")
        return 0

    files = [pathlib.Path(p) for p in args.config] if args.config else sorted(CAT.rglob("config.json"))
    lp = pathlib.Path(args.lexicon)
    if lp.exists():
        lex = json.loads(lp.read_text())
    else:  # 词典缺失：先对现有 catalog 内存 build（不落盘）
        print("WARN: 词典缺失，先对现有 catalog 内存 build 基线", file=sys.stderr)
        lex = build_lexicon(sorted(CAT.rglob("config.json")))
    report, unknown = scan(files, lex)
    print(report)
    if args.fail_on_unknown and unknown:
        return 1
    return 0


def self_test() -> int:
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="tech_watch_selftest_"))
    new_cfg = tmp / "fixture-new.json"
    new_cfg.write_text(json.dumps({
        "architectures": ["NewKVForCausalLM"],
        "model_type": "newkv",
        "lastkv_donor_layers": [0, 16, 32],
        "sink_tokens": 4,
        "attention_type": "quadratic_sparse",
        "num_key_value_heads": 4,
        "rope_scaling": {"type": "yarn", "factor": 4.0},
    }, indent=1))
    bad_cfg = tmp / "fixture-bad.json"
    bad_cfg.write_text("Temporary Redirect. Redirecting to /api/resolve-cache/...")

    lex = build_lexicon(sorted(CAT.rglob("config.json")))
    report, _ = scan([new_cfg, bad_cfg], lex)
    print(report)
    print("=" * 60)
    must = ["lastkv_donor_layers", "sink_tokens", "quadratic_sparse"]
    # 已知指纹绝不能误报：行级检查，避免 "num_key_value_heads" 被子串误命中。
    bad = [ln for ln in report.splitlines()
           if ("`num_key_value_heads`" in ln and ln.startswith("- `"))
           or ("= `yarn`" in ln)]
    miss = [m for m in must if m not in report]
    if miss:
        print(f"FAIL: 未标为新指纹: {miss}")
        return 1
    if bad:
        print("FAIL: 已知指纹被误报:\n" + "\n".join(bad))
        return 1
    print("PASS: 3 个新指纹全部标出；num_key_value_heads / rope_scaling.type=yarn 无误报")
    return 0


if __name__ == "__main__":
    sys.exit(main())
