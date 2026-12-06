# Qwen4-35B-A3B · 架构证据链（source_evidence）

方法：四层证据交叉验证，**不下载权重**也能核对——
① 官方 config.json（本目录，sha256 `14f1a743…`）
② 参考实现 forward 源码（transformers main）
③ checkpoint 张量名单 + safetensors header 抽样（`model.safetensors.index.json` 1466 个张量；对 shard 1/32/33 做 HTTP Range 读 header 实测 shape/dtype）
④ 跨框架实现比对（SGLang + vLLM——vLLM 以 **Qwen4Exp** 命名（包 `vllm/models/qwen4_exp/`），2026-08-26 已首发合入 #48337；本页 2026-12-06 晨检按 "qwen4" 搜索曾误报「未支持」，当晚按 qwen4_exp 复核纠正）

字节级对账：`tooling/derive_qwen4.py` 由 ①② 推导全部 1466 张量字节数 = `total_size 113,646,523,896`，**diff 0**。

代码锚点（行号按此 commit 核对）：

```
T transformers @cff9901b (2026-12-04) models/qwen4_moe/modeling_qwen4_moe.py（2779 行）
S SGLang       @37c6b4cf (2026-12-03) sglang/srt/models/qwen4_exp.py（+ qwen4_exp_mtp.py / qwen4_exp_ple_table.py）
V vLLM         @f7a4f898 (2026-12-06) vllm/models/qwen4_exp/：nvidia|amd|xpu model.py+mtp.py · common/hyperconnection.py（GatedResidual）· qsa_indexer.py · ngram_embedding.py · ple.py；registry 注册 Qwen4ExpForCausalLM/ForConditionalGeneration；首发 #48337（2026-08-26）
```

## 已证实（config ∧ ckpt ∧ 源码 ∧ 跨框架）

- **文本塔 40 层混合**：每 4 层 = 3×Gated DeltaNet + 1×full attention（full 在 3,7,…,39）。ckpt `linear_attn.*`×30 / `self_attn.*`×10 ✓
- **GDN** 与 Qwen3.6 同构：`in_proj_qkv [8192,2048]`、`in_proj_z [4096,2048]`、`in_proj_a/b [32,2048]`、`conv1d [8192,1,4]`、`norm [128]`、`A_log/dt_bias [32]`、`out_proj [2048,4096]`；NKL16×KDL128、NVL32×VDL128、K4。
- **门控 GQA full attention**：`q_proj [8192,2048]` 内含 query+gate（`chunk(2)`，输出 `×sigmoid(gate)` 于 o_proj 前）；q/k norm 256；NH16/NKV2/HD256；partial RoPE 0.25（64 维）；M-RoPE interleaved [11,11,10]；θ=1e7；ctx 1,048,576。
- **QSA（Qwen Sparse Attention）**：每 full-attn 层带 `QSAIndexer`（源码 1292–1373）：fused `index_qk_proj [640,2048]` = 4×q头 + 1×k头，各 128 维；打分 `relu(q·k).sum(4 heads)/√128`；k 按 **4 token 一组**压缩（`prepare_compression_groups` 1116，组=mean(cat(k,cos,sin))→k_layernorm→组起点 RoPE）；**完整组** Top-`2048//4 = 512 组`（`select_compression_indices` 1182，budget 以 token 计）→ 展开回 2048 个 token 的物理 KV 索引；尾部不满组不进预算另算；注意力只在选中集上算（`build_attention_mask_from_topk` + `indices=`）。
- **Hyper-Connections（4 流残差）**：`hc_count 4` → 残差为 4×H=8192 宽贯穿全塔（`embed.repeat(1,1,4)` 1662）；每层两组 `GatedResidual`（1491）：`hc_norm`（4H 分组 RMSNorm）→ `sigmoid(up(silu(down(x)/4)))` 加权平均 4 流→1 流进子层；子层输出 `×2·sigmoid(block_inject/4)` 注回 4 流（1518,1564）；塔顶 `hyper_connection_mixer`（无 inject）收回 H。**无独立 input/post norm、无 final norm**（index 中不存在）✓
  - ③ 层抽样（shard 32 header，2026-12-06）：`input_mix_weight_down [256,8192]`、`block_inject_weight [4,8192]` 实测；index 计数 HC 张量 334 = 核心 40 层×2 组×4 + 塔顶 3 + MTP（2 组×4+3）。**ckpt 不存在融合 `in_proj_ba`**（b/a 各存一个 Linear，矩阵流 `W_baᵀ[2048,64]` 是融合视图口径）。核心 HC 参数 = 80×(8192+256·8192+8192·256+4·8192) + 塔顶(8192+2·256·8192) = **343.0M**。
- **PLE（仅第 2 层，1-based）**：`ple_layer_ids [2]` → `layers.1.ple.*`（源码 1531 `index(layer_idx+1)`；vLLM `nvidia/model.py` 289-291 `(layer_idx+1) in ple_layer_ids` 同样 1-based，且把 `ple.key/value_proj` 融合进 `kv_proj` 单张量）。hashed n-gram：ngram_size 3 → bigram+trigram ×8 头 = 16 头；每头词表 = **10,000,000 起的连续素数**（ckpt `ngram_heads_vocab_sizes I64[16]` ✓），合计 160,003,086 → pad(÷512) = 160,003,584 行 × 128 维 = **20.480B 参数**（实测 `shard_N [1250028,128]`×128 分片 ✓）；哈希 = splitmix64 派生乘子 + XOR + 取模（757–773）。注入：key/value proj → `gate=sign-preserving√|q·k|/√H → sigmoid` 门控 value 广播到 4 流 + 扩张 depthwise conv（kernel4/dilation3）（912–990）。
- **MoE**：256 experts、top-8、`moe_intermediate 512`；router **softmax→top-8→权重归一化**（716–725），推理路径无 aux bias；shared expert inter 512 + `sigmoid(Linear(H,1))` 门控（743）；ckpt 融合 3D `experts.gate_up_proj/down_proj` ✓
- **MTP**：config `mtp{hybrid:true, 1 层, full_attention}`；ckpt `mtp.*` 31 张量（`fc_embedding/fc_hidden [2048,2048]`、`pre_fc_norm_hidden [8192]`、自带 full attn+indexer+MoE+双 HC+mixer）。**transformers 不实现**（`_keys_to_ignore_on_load_unexpected ^mtp\.` 1001），SGLang 有 `qwen4_exp_mtp.py`，vLLM 有 `nvidia/mtp.py` Qwen4ExpMTP（含 MTP verify 投机解码路径）。
- **视觉塔**（多模态）：27 层 ViT，1152/4304，`qkv [3456,1152]` 无 GQA，`pos_embed [2304,1152]`，merger 4608→2048；patch16/temporal2。
- **参数对账**：文本核心 **35.038B**（= 卡上 "35B"）+ PLE 表 20.480B + MTP 0.859B + 视觉 0.446B = **56.823B** = total_size÷2 ✓。"A3B"：推导激活 ~2.8B（不含 embed/lm_head）/ 3.8B（含）。
- **KV/状态（bf16）**：GQA 10 层 = **20,480 B/token**；QSA 压缩组缓存摊还 ~640 B/token（128 维×2B÷4）；GDN 常数状态 **32.9 MB/序列**（30 层 × (32×128×128 + 3×8192)×2B）。

## 推断（单一来源或命名约定）

- 卡上 "A3B" 的确切口径（不含 PLE 查表、可能不含 embed/lm_head）——官方未给分解。
- ngram `layer_multipliers` 的 seed（config 无 `seed` 键；ckpt buffer 已存 [3]×I64，运行时不依赖）。

## 未知 / 未支持

- ~~vLLM 无 qwen4 实现~~（2026-12-06 纠正：有，命名 Qwen4Exp，见 ④；当初按 "qwen4" 检索漏了 `qwen4_exp` 命名——教训：跨框架检索要先对齐各家命名）
- MTP 层内部接线的精确顺序（transformers 未实现；SGLang `qwen4_exp_mtp.py` / vLLM `nvidia/mtp.py` 可读，本次未展开）。
- 训练期 aux-loss bias 是否参与路由（config `router_aux_loss_coef 0.001`，但推理 forward 无 bias 项）。

## 概念区分（分析纪律）

- **模型架构**（本文）= 权重定义的计算：4 流残差、GDN+QSA 混合、PLE、MTP。
- **推理执行图** = 推理框架实际执行（SGLang 把 PLE ngram 表 pinned host / 可选 fp8；vLLM 亦实现 PLE 查表（common/ngram_embedding.py），并对 QSA 做 NVFP4 KV cache、HC 走定制 Triton kernel——均属执行图/内核层，不影响本页架构结论）。
- **硬件执行** = kernel/通信层（GDN 走 causal_conv1d + chunked delta rule 等），不在本文件范围。
