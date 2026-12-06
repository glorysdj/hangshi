#!/usr/bin/env python3
# Qwen4-35B-A3B 参数/字节推导自校验：config.json → 全部 1466 张量字节数，对比 ckpt total_size。
# 证据链见 categories/text-gen/models/qwen/qwen3-8-flash-next-125b-a6b/source_evidence.md
# 用法：python3 -I tooling/derive_qwen4.py [model.safetensors.index.json 路径，可选]
# （index 可不下载权重，从 hf-mirror 拉：/Qwen/Qwen4-35B-A3B/resolve/main/model.safetensors.index.json）
import json, math, sys, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = json.load(open(os.path.join(ROOT, 'categories/text-gen/models/qwen/qwen3-8-flash-next-125b-a6b/config.json')))
tc = cfg['text_config']; vc = cfg['vision_config']
H=tc['hidden_size']; L=tc['num_hidden_layers']; V=tc['vocab_size']
NH=tc['num_attention_heads']; NKV=tc['num_key_value_heads']; HD=tc['head_dim']
IH_N=tc['indexer_n_heads']; IH_K=tc['indexer_kv_heads']; IHD=tc['indexer_head_dim']
NKL=tc['linear_num_key_heads']; KDL=tc['linear_key_head_dim']
NVL=tc['linear_num_value_heads']; VDL=tc['linear_value_head_dim']; K=tc['linear_conv_kernel_dim']
E=tc['num_experts']; AK=tc['num_experts_per_tok']; EI=tc['moe_intermediate_size']; SEI=tc['shared_expert_intermediate_size']
HC=tc['hc_count']; HCL=tc['hc_lowrank']; HX=H*HC
NF=sum(1 for t in tc['layer_types'] if t=='full_attention'); NL=L-NF
NG=tc['ngram_size']; HP=tc['heads_per_ngram']; NHEADS=(NG-1)*HP
PED=tc['ple_embed_dim']; HED=PED//NHEADS; PC=tc['ple_conv_kernel_size']
tie = cfg.get('tie_word_embeddings', False)

# ngram 表：NHEADS 个 >=base 的连续素数求和，pad 到 divisible_by（实测 shard [1250028,128]×128）
def is_prime(v):
    if v<2: return False
    if v%2==0: return v==2
    d=3
    while d*d<=v:
        if v%d==0: return False
        d+=2
    return True
base=tc['ngram_vocab_size_base']; div=tc['make_ngram_vocab_size_divisible_by']
sizes=[]; p=base-1
for i in range(NHEADS):
    p+=1
    while not is_prime(p): p+=1
    sizes.append(p)
ngram_rows=math.ceil(sum(sizes)/div)*div
assert ngram_rows==320001536, ngram_rows

ATT = H*(2*NH*HD) + 2*H*(NKV*HD) + (NH*HD)*H + 2*HD \
    + H*(IH_N*IHD + IH_K*IHD) + 2*IHD                      # 门控GQA + QSA indexer
convd = 2*NKL*KDL + NVL*VDL
GDN = H*convd + H*NVL*VDL + 2*H*NVL + K*convd + VDL + 2*NVL + (NVL*VDL)*H
FF  = H*E + E*3*H*EI + 3*H*SEI + H
FFa = H*E + AK*3*H*EI + 3*H*SEI + H                        # active：top-8 + shared
HCG = HX + HCL*HX + HX*HCL + HC*HX                         # 每组 GatedResidual
HCM = HX + HCL*HX + HX*HCL                                  # 塔顶 mixer（无 inject）
PLE = HX*H + H*H + 3*HX + PC*HX                             # PLE 不含 ngram 表
PLE_bufs = NG + 2*NHEADS                                    # I64 buffers
NGRAM = ngram_rows*HED
MTP = ATT + FF + 2*HCG + HCM + 2*H*H + H + HX

d=vc['hidden_size']; I2=vc['intermediate_size']; D=vc['depth']
OD=vc['out_hidden_size']; P=vc['patch_size']; TP=vc['temporal_patch_size']
MERGE=vc['spatial_merge_size']; dep=vc['num_position_embeddings']
VIS = d*3*TP*P*P + d + dep*d \
    + D*( (3*d)*d + 3*d + d*d + d + I2*d + I2 + I2*d + d + 4*d ) \
    + 2*d + (d*MERGE*MERGE)**2 + d*MERGE*MERGE + OD*(d*MERGE*MERGE) + OD

Eml = V*H; lm = 0 if tie else V*H
core = Eml + NF*ATT + NL*GDN + L*(FF+2*HCG) + HCM + PLE + PLE_bufs + lm
total = core + MTP + NGRAM + VIS
act  = Eml + NF*ATT + NL*GDN + L*(FFa+2*HCG) + HCM + PLE + lm

pred = 2*(total - PLE_bufs) + 8*PLE_bufs
EXPECTED = 359999963128  # ckpt metadata.total_size（index.json，2026-12-06 抓）
if len(sys.argv)>1:
    EXPECTED = int(json.load(open(sys.argv[1]))['metadata']['total_size'])

kv_tok = NF*2*NKV*HD*2
grp_cache = NF*IHD*2//tc['indexer_compress_ratio']
gdn_state = NL*(NVL*KDL*VDL*2 + (K-1)*convd*2)

print(json.dumps(dict(
  L=L,NF=NF,NL=NL,H=H,NH=NH,NKV=NKV,HD=HD,V=V,E=E,AK=AK,
  coreB=round(core/1e9,3), mtpB=round(MTP/1e9,3), visB=round(VIS/1e9,3),
  ngramB=round(NGRAM/1e9,3), totalB=round(total/1e9,3), actB=round(act/1e9,3),
  pred_bytes=int(pred), expected_bytes=int(EXPECTED), diff_bytes=int(pred-EXPECTED),
  kv_tok_B_per_token=kv_tok, qsa_group_cache_B_per_token=grp_cache,
  gdn_state_B_per_seq=gdn_state), indent=1, ensure_ascii=False))
assert pred==EXPECTED, f"字节对账失败 diff={pred-EXPECTED}"
print('OK · 字节级对账 diff=0')
