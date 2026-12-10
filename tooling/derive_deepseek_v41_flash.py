#!/usr/bin/env python3
# DeepSeek-V4.1-Flash（官方标称 552B-A18B）参数/字节推导自校验：
#   config.json（嵌套 text_config/vision_config）→ 逐层逐张量类推导全部 96,085 个张量字节，
#   对比 ckpt metadata.total_size = 510,286,023,000。
# 量化口径（config.quantization_config：fp8 weight_block_size [32,32] + expert_dtype fp4）：
#   · attn / shared 专家 / engram.wkv / mtp.main_proj = F8_E4M3（1B/参数）+ F8_E8M0 分块 scale，块 32×32
#   · 路由专家（含 MTP 的 128 专家）= fp4 打包进 I8（2 参数/字节）+ 每 32 参数一个 E8M0（沿输入维）
#   · Engram 表 = F8_E4M3 [N, head_dim] + E8M0 [N, head_dim/32]（每行 8 个 scale）
#   · norm / gate.weight / compressor wkv·wgate / indexer wk·weights_proj / engram q·k_weight / vision / aligner = BF16
#   · hc_* / attn_sink / gate.bias / gate.bias_vl = F32
# 结构关键（证据链见 categories/text-gen/models/deepseek/deepseek-v4-1-flash/source_evidence.md）：
#   · 40 层里只有 4 个 KV 源层带压缩器（kv_source_layer_ids），8 个 index 源层带 Indexer；
#     其余层复用最近的前置源层（V vLLM models/deepseek_v4/v41/attention.py:417-462 max(s<=i)）
#   · compress_ratio ∈ {1,2}：ratio>1 才有 wgate（V V41_compressor.py:317 has_gate）
#   · 前 3 层不是 hash-MoE（与 V4-Pro 不同）；每层都有 gate.bias + gate.bias_vl
#   · Engram 只在 engram_layer_ids（第 1、14 层），两张表行数 = engram_num_embeddings
#   · MTP ×3（DSpark 草稿）：MoE 缩到 dspark_n_routed_experts=128、top-3，带 main_proj[H, 3H]
# 用法：
#   python3 -I tooling/derive_deepseek_v41_flash.py [index.json]                 # 对 total_size
#   python3 -I tooling/derive_deepseek_v41_flash.py <index.json> <header_groups.json>  # 再逐类对账
import json, math, re, sys, os, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = json.load(open(os.path.join(ROOT, 'categories/text-gen/models/deepseek/deepseek-v4-1-flash/config.json')))
T  = cfg['text_config']; VIS = cfg['vision_config']
H  = T['hidden_size']; L = T['num_hidden_layers']; V = T['vocab_size']
NH = T['num_attention_heads']; NKV = T['num_key_value_heads']; HD = T['head_dim']
QL = T['q_lora_rank']; OL = T['o_lora_rank']; OG = T['o_groups']
E  = T['n_routed_experts']; AK = T['num_experts_per_tok']; SE = T['n_shared_experts']
EI = T['moe_intermediate_size']
INH = T['index_n_heads']; IHD = T['index_head_dim']
HC = T['hc_mult']; NMTP = T['num_nextn_predict_layers']
KVS = list(T['kv_source_layer_ids']); IDX = list(T['index_source_layer_ids'])
ENG = list(T['engram_layer_ids']); EN = list(T['engram_num_embeddings'])
NGN = T['engram_max_ngram_size']; NGH = T['engram_n_heads']; NHD = T['engram_head_dim']
ME = T['dspark_n_routed_experts']; MAK = T['dspark_num_experts_per_tok']
MRK = T['dspark_markov_rank']
BS = cfg['quantization_config']['weight_block_size']          # [32,32]
ratios = T['compress_ratios'][:L]
assert len(T['compress_ratios']) == L + NMTP                 # 每个 MTP 层多一个 0
QD = NH*HD
assert ratios.count(2) == 18 and ratios.count(1) == 20 and ratios.count(0) == 2, collections.Counter(ratios)

def W(r,c): return r*c
def S8(r,c): return math.ceil(r/BS[0])*math.ceil(c/BS[1])     # fp8 分块 scale 字节
def F8(r,c): return W(r,c)+S8(r,c)
def P4W(r,c): return r*c//2                                   # fp4 打包（2 参数/字节）
def P4S(r,c): return r*(c//32)                                # 每 32 参数一个 E8M0（沿输入维）
def coff(t): return 1 + (t == 4)                              # V4.1 只有 ratio 1/2 → coff 恒 1

pred = collections.Counter()
def acc(k, v, n=1): pred[k] += v*n

def attn_classes(tag):
    p = lambda s: f'{tag}.{s}'
    acc(p('attn.wq_a.weight'), W(QL,H));      acc(p('attn.wq_a.scale'), S8(QL,H))
    acc(p('attn.wq_b.weight'), W(QD,QL));     acc(p('attn.wq_b.scale'), S8(QD,QL))
    acc(p('attn.wkv.weight'), W(HD,H));       acc(p('attn.wkv.scale'), S8(HD,H))
    acc(p('attn.wo_a.weight'), W(OG*OL, QD//OG)); acc(p('attn.wo_a.scale'), S8(OG*OL, QD//OG))
    acc(p('attn.wo_b.weight'), W(H,OG*OL));   acc(p('attn.wo_b.scale'), S8(H,OG*OL))
    acc(p('attn.q_norm.weight'), 2*QL); acc(p('attn.kv_norm.weight'), 2*HD)
    acc(p('attn.attn_sink'), 4*NH); acc(p('attn_norm.weight'), 2*H)
def comp_classes(tag, ratio):                                 # 只在 KV 源层
    if ratio == 0: return
    acc(f'{tag}.attn.compressor.wkv.weight', 2*coff(ratio)*HD*H)
    if ratio > 1: acc(f'{tag}.attn.compressor.wgate.weight', 2*coff(ratio)*HD*H)
    acc(f'{tag}.attn.compressor.norm.weight', 2*HD)
def idx_classes(tag, has_own_kv):                             # 只在 index 源层
    acc(f'{tag}.attn.indexer.wq_b.weight', W(INH*IHD,QL)); acc(f'{tag}.attn.indexer.wq_b.scale', S8(INH*IHD,QL))
    acc(f'{tag}.attn.indexer.weights_proj.weight', 2*INH*H)
    if has_own_kv:      # 自带压缩器（KV 源层）的层才有自己的 index 键投影 wk（ckpt 实测 2/8/14/20 四个）
        acc(f'{tag}.attn.indexer.wk.weight', 2*IHD*HD); acc(f'{tag}.attn.indexer.k_norm.weight', 2*IHD)
def ffn_classes(tag, nexp):
    p = lambda s: f'{tag}.{s}'
    acc(p('ffn.gate.weight'), 2*nexp*H); acc(p('ffn.gate.bias'), 4*nexp); acc(p('ffn.gate.bias_vl'), 4*nexp)
    for w in ('w1','w3'):
        acc(p(f'ffn.experts.N.{w}.weight'), P4W(EI,H), nexp); acc(p(f'ffn.experts.N.{w}.scale'), P4S(EI,H), nexp)
    acc(p('ffn.experts.N.w2.weight'), P4W(H,EI), nexp); acc(p('ffn.experts.N.w2.scale'), P4S(H,EI), nexp)
    for w,c in (('w1',EI),('w3',EI),('w2',H)):
        acc(p(f'ffn.shared_experts.{w}.weight'), W(EI if w!='w2' else H, H if w!='w2' else EI))
        acc(p(f'ffn.shared_experts.{w}.scale'),   S8(EI if w!='w2' else H, H if w!='w2' else EI))
    acc(p('ffn_norm.weight'), 2*H)
def hc_classes(tag):
    n = (2+HC)*HC
    for pfx in ('hc_attn','hc_ffn'):
        acc(f'{tag}.{pfx}_fn', 4*n*HC*H); acc(f'{tag}.{pfx}_base', 4*n); acc(f'{tag}.{pfx}_scale', 4*3)
def engram_classes(tag, n_emb):
    acc(f'{tag}.engram.embed.weight', n_emb*NHD, 1)           # F8_E4M3，1B/参数
    acc(f'{tag}.engram.embed.scale', n_emb*(NHD//32), 1)      # 每行 head_dim/32 个 E8M0
    in_f = (NGN-1)*NGH*NHD; out_f = H*(HC+1)                  # S SGLang srt/layers/engram.py:2018-2025
    acc(f'{tag}.engram.wkv.weight', W(out_f,in_f)); acc(f'{tag}.engram.wkv.scale', S8(out_f,in_f))
    acc(f'{tag}.engram.q_weight', 2*HC*H); acc(f'{tag}.engram.k_weight', 2*HC*H)

for i in range(L):
    tag=f'layers.{i}'; r=ratios[i]
    attn_classes(tag); ffn_classes(tag, E); hc_classes(tag)
    if i in KVS: comp_classes(tag, r)                     # 只有 KV 源层自带压缩器
    if i in IDX: idx_classes(tag, i in KVS)               # 只有 index 源层自带 Indexer
    if i in ENG: engram_classes(tag, EN[ENG.index(i)])
acc('embed.weight', 2*V*H); acc('head.weight', 2*V*H); acc('norm.weight', 2*H)
for j in range(NMTP):                                          # MTP：无压缩器/Indexer，MoE 缩到 128 专家
    tag=f'mtp.{j}'
    attn_classes(tag); ffn_classes(tag, ME); hc_classes(tag)
    if j == 0:                                                 # main_proj 只在第 0 个 MTP 层（ckpt 实测）
        acc(f'{tag}.main_proj.weight', W(H, NMTP*H)); acc(f'{tag}.main_proj.scale', S8(H, NMTP*H))
        acc(f'{tag}.main_norm.weight', 2*H)
    if j == NMTP-1:                                            # 只有最后一个 MTP 层带普通 norm（ckpt 实测）
        acc(f'{tag}.norm.weight', 2*H)
    if j == NMTP-1:                                            # DSpark Markov 头 + 置信度头只在最后一层
        acc(f'{tag}.markov_head.embed.weight', 2*V*MRK); acc(f'{tag}.markov_head.head.weight', 2*V*MRK)
        acc(f'{tag}.confidence_head.proj.weight', 2*(H+MRK))   # [1, H+markov_rank]
# 视觉塔 + aligner（多模态入口，不计入文本 LLM 参数量，但要闭合字节）
VS=VIS['hidden_size']; VI=VIS['intermediate_size']; VL=VIS['num_hidden_layers']; P=VIS['patch_size']
acc('vision.patch_embed.proj.weight', 2*W(VS, 3*P*P)); acc('vision.patch_embed.proj.bias', 2*VS)
acc(f'vision.blocks.N.norm1.weight', 2*VS, VL)
acc(f'vision.blocks.N.attn.wqkv.weight', 2*W(3*VS,VS), VL); acc(f'vision.blocks.N.attn.wqkv.bias', 2*3*VS, VL)
acc(f'vision.blocks.N.attn.wo.weight', 2*W(VS,VS), VL);     acc(f'vision.blocks.N.attn.wo.bias', 2*VS, VL)
acc(f'vision.blocks.N.norm2.weight', 2*VS, VL)
acc(f'vision.blocks.N.mlp.w1.weight', 2*W(2*VI,VS), VL); acc(f'vision.blocks.N.mlp.w2.weight', 2*W(VS,VI), VL)
acc('vision.norm.weight', 2*VS)
acc('aligner.w1.weight', 2*W(H, VS*VIS['downsample_ratio']**2)); acc('aligner.w1.bias', 2*H)
acc('aligner.w2.weight', 2*W(H,H)); acc('aligner.w2.bias', 2*H)
for t in ('image_start','image_end','image_newline'): acc(t, 2*H)

pred_bytes = sum(pred.values())

# 逻辑参数量（fp4 按 1 参数计）
def attn_params():  return QL*H + QD*QL + HD*H + OL*QD + H*OG*OL + QL + HD + NH
def comp_params(r):
    if r == 0: return 0
    return (2 if r>1 else 1)*coff(r)*HD*H + HD
def idx_params(has_own_kv):
    return INH*IHD*QL + INH*H + ((IHD*HD + IHD) if has_own_kv else 0)
def ffn_params(nexp, active=False, ak=None):
    return nexp*H + 2*nexp + ((ak if active else nexp))*3*H*EI + SE*3*H*EI
def hc_params(): return (2+HC)*HC*HC*H + (2+HC)*HC + 3
def engram_params(n_emb): return n_emb*NHD + (NGN-1)*NGH*NHD*H*(HC+1) + 2*HC*H

lay_p   = sum(attn_params() + (comp_params(ratios[i]) if i in KVS else 0)
              + (idx_params(i in KVS) if i in IDX else 0)
              + ffn_params(E)+2*hc_params()
              + (engram_params(EN[ENG.index(i)]) if i in ENG else 0) for i in range(L))
lay_p_a = sum(attn_params() + (comp_params(ratios[i]) if i in KVS else 0)
              + (idx_params(i in KVS) if i in IDX else 0)
              + ffn_params(E,True,AK)+2*hc_params()
              + ((engram_params(EN[ENG.index(i)]) if i in ENG else 0)) for i in range(L))
mtp_p   = attn_params() + ffn_params(ME) + 2*hc_params()
mtp_p_a = attn_params() + ffn_params(ME,True,MAK) + 2*hc_params()
main_p  = H*NMTP*H + 2*H                  # mtp.0 main_proj+main_norm · 最后一个 MTP 层 norm
mkv_p   = 2*V*MRK + (H+MRK)               # mtp.N-1 的 Markov 头 embed/head + confidence_head
ENG_TABLE_P = sum(n*NHD for n in EN)       # Engram 查询表参数（gather 查表，不是每 token 的 GEMM）
engram_p = sum(engram_params(n) for n in EN)
total_p  = 2*V*H + H + lay_p + NMTP*mtp_p + main_p + mkv_p
# 激活口径：Engram 大表是 gather 查表（每 token 只读 (n-1)·n_heads 行），不计入每 token 计算参数
act_p    = 2*V*H + H + lay_p_a + NMTP*mtp_p_a - ENG_TABLE_P
vis_p    = (VS*3*P*P + VS) + VL*(2*VS + 3*VS*VS + 3*VS + VS*VS + VS + 2*VS + 2*VS + VS*VI + 2*VS + VS + 2*VS) \
           + VS + H*(VS*VIS['downsample_ratio']**2) + H + H*H + H + 3*H

# 每 token 缓存：只有 KV 源层存压缩 state（state_dim=2·head_dim；ratio=1 无 gate → head_dim）
#   其余层复用 max(s<=i) 的源层（V V41_attention.py:454-458）
kv_tok = sum((2 if ratios[i] > 1 else 1)*HD*2//ratios[i] for i in KVS)
# Indexer 键：8 个 index 源层，键宽 index_head_dim=128，压缩率同层 ratio
idx_tok = sum(IHD*2//ratios[i] for i in IDX)

EXPECTED = 510286023000
if len(sys.argv) > 1: EXPECTED = int(json.load(open(sys.argv[1]))['metadata']['total_size'])
print(json.dumps(dict(
    L=L, ratio2=ratios.count(2), ratio1=ratios.count(1), ratio0=ratios.count(0),
    kv_src=KVS, idx_src=IDX, engram_layers=ENG,
    H=H, NH=NH, HD=HD, QL=QL, OL=OL, OG=OG, E=E, AK=AK, EI=EI, HC=HC, MTP=NMTP, MTP_experts=ME,
    tensor_classes=len(pred), totalB=round(total_p/1e9,2), actB=round(act_p/1e9,2),
    actB_no_mtp=round((act_p-(NMTP*mtp_p_a))/1e9,2),
    backboneB=round((2*V*H+H+lay_p)/1e9,2),          # 40 层 + embed/head（含 Engram 表）
    backbone_no_tableB=round((2*V*H+H+lay_p-ENG_TABLE_P)/1e9,2),   # ← 对官方 552B
    mtpB=round((NMTP*mtp_p+main_p+mkv_p)/1e9,2), visB=round(vis_p/1e9,2),
    engramTableB=round(ENG_TABLE_P/1e9,2), engramB=round(engram_p/1e9,2),
    totalB_no_engram=round((total_p-engram_p)/1e9,2),
    pred_bytes=pred_bytes, expected_bytes=int(EXPECTED), diff_bytes=int(pred_bytes-EXPECTED),
    kv_B_per_token=kv_tok, index_key_B_per_token=idx_tok), indent=1, ensure_ascii=False))
if len(sys.argv) <= 2:
    assert pred_bytes == EXPECTED, f'字节对账失败 diff={pred_bytes-EXPECTED}'

if len(sys.argv) > 2:
    g = json.load(open(sys.argv[2]))
    norm = collections.Counter()
    for k, v in pred.items():
        kk = re.sub(r'^layers\.\d+\.', 'L.', k)
        kk = re.sub(r'^mtp\.\d+\.', 'MTP.', kk)
        kk = re.sub(r'(experts\.)\d+\.', r'\1N.', kk)
        kk = re.sub(r'(blocks\.)\d+\.', r'\1N.', kk)
        if 'engram' in kk:
            m = re.match(r'^layers\.(\d+)\.', k)
            norm[kk + f'|N={m.group(1)}'] += v
        else:
            norm[kk] += v
    bad = [(k, g[k][1], norm.get(k, 0)) for k in g if g[k][1] != norm.get(k, 0)]
    bad += [(k, 0, norm[k]) for k in norm if k not in g]
    for k, real, mine in sorted(bad, key=lambda x: -abs(x[1]-x[2]))[:15]:
        print(f'  BAD {k:44s} ckpt={real:>16,d}  pred={mine:>16,d}  diff={mine-real:>+16,d}')
    assert not bad, f'{len(bad)} 个类不一致'
    print(f'逐类对账：{len(g)} 个张量类 全部 diff=0')
assert pred_bytes == EXPECTED
print('OK · 字节级对账 diff=0')
