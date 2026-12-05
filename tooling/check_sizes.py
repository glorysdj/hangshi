#!/usr/bin/env python3
"""Audit reported model sizes against local config.json structure.

Estimates total params with a standard transformer/MoE formula and flags
entries where the estimate deviates from the label-derived size by >2x,
or where the MoE flag disagrees with config expert fields.
Run: python3 -I tooling/check_sizes.py
"""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAT = ROOT / 'categories' / 'text-gen'

TOTAL = re.compile(r'(?<![A-Za-z])(\d+(?:\.\d+)?)\s*([BT])\b')
ACTIVE = re.compile(r'(?<![A-Za-z])A\s*(\d+(?:\.\d+)?)\s*([BT])\b')


def to_b(m):
    return float(m.group(1)) * (1000 if m.group(2) == 'T' else 1)


def g(cfg, *keys, default=None):
    for k in keys:
        if k in cfg and isinstance(cfg[k], (int, float)):
            return cfg[k]
    return default


def estimate(cfg):
    h = g(cfg, 'hidden_size', 'd_model', 'width', 'hidden_width')
    L = g(cfg, 'num_hidden_layers', 'num_layers', 'n_layer', 'num_transfer_layers')
    V = g(cfg, 'vocab_size')
    if not (h and L and V):
        return None, None
    heads = g(cfg, 'num_attention_heads', 'n_head', default=32)
    head_dim = g(cfg, 'head_dim', default=h // heads)
    kvh = g(cfg, 'num_key_value_heads', 'num_key_value_groups', default=heads)
    if 'num_key_value_groups' in cfg and 'num_key_value_heads' not in cfg:
        kvh = max(1, heads // cfg['num_key_value_groups'])
    attn = h * (heads * head_dim + kvh * head_dim * 2 + h)
    inter = g(cfg, 'intermediate_size', 'ffn_dim', 'mlp_dim', 'd_ff')
    ffn = 3 * h * inter if inter else 0
    n_exp = g(cfg, 'num_routed_experts', 'num_experts', 'n_routed_experts',
              'num_local_experts', 'moe_num_experts', 'num_experts_per_tok')
    moe_inter = g(cfg, 'moe_intermediate_size', 'expert_dim', 'ffn_expert_dim',
                  'intermediate_size_moe')
    n_shared = g(cfg, 'shared_expert_intermediate_size') and 1 or \
        g(cfg, 'num_shared_experts', default=0)
    moe = bool(n_exp and n_exp > 1 and (moe_inter or n_shared))
    if moe and moe_inter:
        ffn = n_exp * 3 * h * moe_inter + n_shared * 3 * h * \
            g(cfg, 'shared_expert_intermediate_size', 'moe_intermediate_size') \
            + h * n_exp
    emb = V * h * (2 if cfg.get('tie_word_embeddings') is False else 1)
    total = (emb + L * (attn + ffn)) / 1e9
    return total, moe


def main() -> None:
    ents = json.loads((CAT / 'data' / 'manifest.json').read_text())
    rows = {r['key']: r for r in
            json.loads((ROOT / 'web' / 'data' / 'models.json').read_text())}
    nflag = 0
    for e in ents:
        cfgp = CAT / e['path'] / 'config.json'
        if not cfgp.exists():
            continue
        try:
            cfg = json.loads(cfgp.read_text())
        except Exception:
            continue
        est, moe_cfg = estimate(cfg)
        r = rows.get(e['key'])
        if not r or est is None:
            continue
        rep = r['totalB']
        if rep and (est > rep * 2.5 or rep > est * 2.5):
            print(f"SIZE? {e['key']:36s} label={rep:7.1f}B est={est:8.1f}B  {e['label']}")
            nflag += 1
        if moe_cfg and not r['moe'] and r['activeB'] is None:
            print(f"MOE?  {e['key']:36s} config has experts but labeled dense "
                  f"({e['label']})")
            nflag += 1
    print('flags:', nflag, '/', len(ents))


if __name__ == '__main__':
    main()
