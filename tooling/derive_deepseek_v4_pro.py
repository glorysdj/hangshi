#!/usr/bin/env python3
# DeepSeek-V4-Pro (官方标称 1.6T-A58B) 参数/字节推导自校验：
#   config.json → 逐层逐张量类推导全部 145,116 个张量的字节数，对比 ckpt metadata.total_size。
# 量化是 fp8 + fp4 混合，所以字节按 dtype 分类算（不是简单 2B/参数）：
#   · attn / shared 专家 / MTP 投影 = F8_E4M3（1B/参数）+ F8_E8M0 分块 scale，块 128×128
#   · 路由专家 = fp4 打包进 I8（2 参数/字节）+ 每 32 参数一个 E8M0 scale
#   · norm / gate.weight / compressor 的 wkv·wgate = BF16；ape / hc_* / attn_sink / gate.bias = F32
#   · hash_moe 层（前 num_hash_layers 层）用 gate.tid2eid [V,6] I64 静态路由表，且无 gate.bias
# 证据链见 categories/text-gen/models/deepseek/deepseek-v4-pro/source_evidence.md
# 用法：
#   python3 -I tooling/derive_deepseek_v4_pro.py [model.safetensors.index.json]   # 对 total_size
#   python3 -I tooling/derive_deepseek_v4_pro.py <index.json> <header_scan.json>  # 再逐类对账
# header_scan.json = 只读 64 个 shard 的 safetensors header 汇总（{类: [实例数, 字节数]}，不含权重）
import json, math, re, sys, os, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = json.load(open(os.path.join(ROOT, 'categories/text-gen/models/deepseek/deepseek-v4-pro/config.json')))

H  = cfg['hidden_size']; L = cfg['num_hidden_layers']; V = cfg['vocab_size']
NH = cfg['num_attention_heads']; NKV = cfg['num_key_value_heads']; HD = cfg['head_dim']
QL = cfg['q_lora_rank']; OL = cfg['o_lora_rank']; OG = cfg['o_groups']
E  = cfg['n_routed_experts']; AK = cfg['num_experts_per_tok']; SE = cfg['n_shared_experts']
EI = cfg['moe_intermediate_size']
INH = cfg['index_n_heads']; IHD = cfg['index_head_dim']
HC = cfg['hc_mult']; NMTP = cfg['num_nextn_predict_layers']; NHASH = cfg['num_hash_layers']
QD = NH*HD; KVD = NKV*HD
# compress_ratios(0/4/128) → 层类型；compress_rate 默认 CSA=4 / HCA=128
# （transformers src/transformers/models/deepseek_v4/configuration_deepseek_v4.py:28-32,144）
R2T = {0:'sliding', 4:'csa', 128:'hca'}; CR = {'csa':4, 'hca':128}
lt = [R2T[r] for r in cfg['compress_ratios'][:L]]
assert len(lt) == L and lt.count('csa') == 30 and lt.count('hca') == 31, collections.Counter(lt)

def W(r,c):            return r*c                                # 权重元素数
def S8(r,c):           return math.ceil(r/128)*math.ceil(c/128)  # fp8 分块 scale 字节
def P4W(r,c):          return r*c//2                              # fp4 打包字节
def P4S(r,c):          return r*(c//32)                           # fp4 每 32 参数一个 scale
def comp(t):           return ((2 if t=='csa' else 1)*HD, CR[t])  # projection_dim=(1+overlap)·head_dim

pred = collections.Counter()
def acc(k, v, n=1): pred[k] += v*n

def attn_classes(tag, t):
    p = lambda s: f'{tag}.{s}'
    acc(p('attn.wq_a.weight'), W(QL,H));      acc(p('attn.wq_a.scale'), S8(QL,H))
    acc(p('attn.wq_b.weight'), W(QD,QL));     acc(p('attn.wq_b.scale'), S8(QD,QL))
    acc(p('attn.wkv.weight'), W(KVD,H));      acc(p('attn.wkv.scale'), S8(KVD,H))
    acc(p('attn.wo_a.weight'), W(OG*OL, QD//OG)); acc(p('attn.wo_a.scale'), S8(OG*OL, QD//OG))
    acc(p('attn.wo_b.weight'), W(H,OG*OL));   acc(p('attn.wo_b.scale'), S8(H,OG*OL))
    acc(p('attn.q_norm.weight'), 2*QL); acc(p('attn.kv_norm.weight'), 2*HD)
    acc(p('attn.attn_sink'), 4*NH); acc(p('attn_norm.weight'), 2*H)
    if t != 'sliding':
        pd, cr = comp(t)
        acc(p('attn.compressor.wkv.weight'), 2*pd*H); acc(p('attn.compressor.wgate.weight'), 2*pd*H)
        acc(p('attn.compressor.ape'), 4*cr*pd);       acc(p('attn.compressor.norm.weight'), 2*HD)
        if t == 'csa':
            acc(p('attn.indexer.wq_b.weight'), W(INH*IHD,QL)); acc(p('attn.indexer.wq_b.scale'), S8(INH*IHD,QL))
            acc(p('attn.indexer.weights_proj.weight'), 2*INH*H)
            acc(p('attn.indexer.compressor.wkv.weight'), 2*2*IHD*H)
            acc(p('attn.indexer.compressor.wgate.weight'), 2*2*IHD*H)
            acc(p('attn.indexer.compressor.ape'), 4*cr*2*IHD)
            acc(p('attn.indexer.compressor.norm.weight'), 2*IHD)
def attn_params(t):
    p = QL*H + QD*QL + KVD*H + OL*QD + H*OG*OL + QL + HD + NH
    if t != 'sliding':
        pd, cr = comp(t); p += 2*pd*H + cr*pd + HD
        if t == 'csa': p += INH*IHD*QL + INH*H + 2*(2*IHD*H) + cr*2*IHD + IHD
    return p

def ffn_classes(tag, hash_layer):
    p = lambda s: f'{tag}.{s}'
    acc(p('ffn.gate.weight'), 2*E*H)
    if hash_layer: acc(p('ffn.gate.tid2eid'), 8*V*6)      # [V, top-k] I64：token id → 专家 id
    else:          acc(p('ffn.gate.bias'), 4*E)
    for w in ('w1','w3'):
        acc(p(f'ffn.experts.N.{w}.weight'), P4W(EI,H), E); acc(p(f'ffn.experts.N.{w}.scale'), P4S(EI,H), E)
    acc(p('ffn.experts.N.w2.weight'), P4W(H,EI), E);       acc(p('ffn.experts.N.w2.scale'), P4S(H,EI), E)
    acc(p('ffn.shared_experts.w1.weight'), W(EI,H)); acc(p('ffn.shared_experts.w1.scale'), S8(EI,H))
    acc(p('ffn.shared_experts.w3.weight'), W(EI,H)); acc(p('ffn.shared_experts.w3.scale'), S8(EI,H))
    acc(p('ffn.shared_experts.w2.weight'), W(H,EI)); acc(p('ffn.shared_experts.w2.scale'), S8(H,EI))
    acc(p('ffn_norm.weight'), 2*H)
def ffn_params(active=False):
    return E*H + (E if not active else E) + (AK if active else E)*3*H*EI + SE*3*H*EI

def hc_classes(tag):
    n = (2+HC)*HC                                                 # (2+hc_mult)·hc_mult
    for pfx in ('hc_attn','hc_ffn'):
        acc(f'{tag}.{pfx}_fn', 4*n*HC*H); acc(f'{tag}.{pfx}_base', 4*n); acc(f'{tag}.{pfx}_scale', 4*3)
def hc_head_classes(tag=''):
    acc(f'{tag}hc_head_fn', 4*HC*HC*H); acc(f'{tag}hc_head_base', 4*HC); acc(f'{tag}hc_head_scale', 4*1)
def hc_params():
    n = (2+HC)*HC; return n*HC*H + n + 3
def hc_head_params(): return HC*HC*H + HC + 1

for i,t in enumerate(lt):
    attn_classes(f'layers.{i}', t); ffn_classes(f'layers.{i}', i < NHASH); hc_classes(f'layers.{i}')
acc('embed.weight', 2*V*H); acc('head.weight', 2*V*H); acc('norm.weight', 2*H); hc_head_classes()
for j in range(NMTP):                       # MTP 层无 compressor/indexer（ckpt 实测）
    tag = f'mtp.{j}.'
    attn_classes(tag.rstrip('.'), 'sliding'); ffn_classes(tag.rstrip('.'), False); hc_classes(tag.rstrip('.'))
    hc_head_classes(tag); acc(tag+'norm.weight', 2*H); acc(tag+'enorm.weight', 2*H); acc(tag+'hnorm.weight', 2*H)
    acc(tag+'e_proj.weight', W(H,H)); acc(tag+'e_proj.scale', S8(H,H))
    acc(tag+'h_proj.weight', W(H,H)); acc(tag+'h_proj.scale', S8(H,H))

pred_bytes = sum(pred.values())

# 逻辑参数量（fp4 按 1 参数计，不按字节）
lay_p   = sum(attn_params(lt[i]) + ffn_params(False) + 2*hc_params() for i in range(L))
lay_p_a = sum(attn_params(lt[i]) + ffn_params(True)  + 2*hc_params() for i in range(L))
mtp_p   = attn_params('sliding') + ffn_params(False) + 2*hc_params() + hc_head_params() + 2*H*H + 3*H
mtp_p_a = attn_params('sliding') + ffn_params(True)  + 2*hc_params() + hc_head_params() + 2*H*H + 3*H
hash_tab_p = NHASH*V*6
total_p = 2*V*H + H + hc_head_params() + lay_p + NMTP*mtp_p + hash_tab_p
act_p   = 2*V*H + H + hc_head_params() + lay_p_a + NMTP*mtp_p_a
# 每 token 的缓存：压缩器每条目只存 1 个向量 state_dim = 2·coff·head_dim（kv_state‖score_state；
#   coff = 1+(ratio==4)，vLLM vllm/models/deepseek_v4/compressor.py:207,351 + MLAAttentionSpec :232-239）
#   CSA 每 4 token 一条(2048 维)，HCA 每 128 token 一条(1024 维)；CSA 另存 indexer 自己的小压缩器 state(512 维)
COFF = {'csa':2, 'hca':1}
kv_tok  = sum(2*COFF[t]*HD*2//CR[t] + (2*2*IHD*2//CR[t] if t=='csa' else 0) for t in lt)
idx_tok = sum(2*2*IHD*2//CR[t] for t in lt if t=='csa')

EXPECTED = 864704792696                     # ckpt metadata.total_size（2026-12-08 抓 hf-mirror）
if len(sys.argv) > 1:
    EXPECTED = int(json.load(open(sys.argv[1]))['metadata']['total_size'])
print(json.dumps(dict(
    L=L, L_csa=lt.count('csa'), L_hca=lt.count('hca'), L_hash=NHASH,
    H=H, NH=NH, HD=HD, QL=QL, OL=OL, OG=OG, E=E, AK=AK, EI=EI, HC=HC, MTP=NMTP,
    tensor_classes=len(pred), totalB=round(total_p/1e9,2), actB=round(act_p/1e9,2),
    actB_no_lm=round((act_p-2*V*H)/1e9,2),
    pred_bytes=pred_bytes, expected_bytes=int(EXPECTED), diff_bytes=int(pred_bytes-EXPECTED),
    kv_B_per_token=kv_tok, index_key_B_per_token=idx_tok), indent=1, ensure_ascii=False))
assert pred_bytes == EXPECTED, f'字节对账失败 diff={pred_bytes-EXPECTED}'

if len(sys.argv) > 2:                       # 逐类对账（header 全量扫描，不含权重）
    g = json.load(open(sys.argv[2]))
    norm = collections.Counter()            # layers.7.… / mtp.0.… → L.… / MTP.…（同类合并）
    for k, v in pred.items():
        kk = re.sub(r'^layers\.\d+\.', 'L.', k)
        kk = re.sub(r'^mtp\.\d+\.', 'MTP.', kk)
        norm[kk] += v
    bad = [(k, g[k][1], norm.get(k, 0)) for k in g if g[k][1] != norm.get(k, 0)]
    bad += [(k, 0, norm[k]) for k in norm if k not in g]
    assert not bad, bad[:6]
    print(f'逐类对账：{len(g)} 个张量类 全部 diff=0')
print('OK · 字节级对账 diff=0')
