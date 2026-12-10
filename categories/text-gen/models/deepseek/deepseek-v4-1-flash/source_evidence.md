# DeepSeek-V4.1-Flash (552B-A18B) · 架构证据链（source_evidence）

方法：四层证据交叉验证，**不下载权重**也能核对——
① 官方 config.json（本目录，sha256 `8be45ce0…`，抓自 `deepseek-ai/DeepSeek-V4.1-Flash/resolve/main/config.json`；注意是嵌套 `text_config`/`vision_config`）
② 参考实现 forward 源码：**transformers main 无 `deepseek_v41`**（2026-12-10 复查 `src/transformers/models/` 只有 `deepseek_v4 / v3 / v32 …`）→ ② 层锚点只能用 vLLM + SGLang
③ checkpoint 张量名单 + **全部 48 个 shard 的 safetensors header 扫描**（只 Range 读 header，不读权重）：96,085 个张量，逐类汇总存 `header_scan.json`
④ 跨框架实现比对（vLLM `vllm/models/deepseek_v41/`、SGLang `deepseek_v4.py` 内的 V4.1 类 + `srt/layers/engram.py`）

字节级对账：`tooling/derive_deepseek_v41_flash.py` 由 ①② 推导全部 96,085 张量字节 = `metadata.total_size 510,286,023,000`，**diff 0**；带 `header_scan.json` 再跑一次可**逐类（120 个张量类）对账 diff 0**。

代码锚点（行号按此 commit 核对）：

```
T transformers   —— 未支持（无 deepseek_v41 目录，2026-12-10 复查 main）
V vLLM           @75b6ad67 (2026-12-08) vllm/models/deepseek_v41/：attention.py:417-462（kv/index 源层复用 max(s≤i)）
                   compressor.py:303-309（compress_ratio ∈ {1,2}）· :317 has_gate=ratio>1 · :344 state_dim=2·head_dim
                   nvidia/model.py · nvidia/dspark.py · common/engram.py · sparse_mla.py · decoder_replay_layers.py
S SGLang         @3d4f0658 (2026-12-08) sglang/srt/models/deepseek_v4.py:1576/1583（源层建 compressor/indexer）· :3427-3435（Engram 层）
                   · :4073 EngramLayout.from_config · :4108 EngramHasher · :79 import C4Indexer（dsv4/indexer.py · dsv4/v41_indexer/）
S SGLang(engram) @be2cd8ae (2026-12-10) sglang/srt/layers/engram.py:2018-2027（Engram.wkv in=(n-1)·n_heads·head_dim、out=H·(hc_mult+1)）
```

## 已证实（config ∧ ckpt ∧ 源码 ∧ 跨框架）

- **40 层文本主干 + 多模态入口**：`text_config` H=5120 / L=40 / heads 64 / head_dim 512 / q_lora 1280 / o_lora 1024 × o_groups 8；vision 塔 32 层 ×1024（wqkv[3072,1024]、mlp w1[5632,1024] 融合 gate/up、patch14 → proj[1024,588]）+ `aligner.w1[5120,9216]`（9216 = 1024×3²，downsample_ratio 3）+ `image_start/end/newline`。
- **源层复用是本页的核心机制**：只有 `kv_source_layer_ids=[2,8,14,20]` 自带压缩器、`index_source_layer_ids=[2,8,14,20,24,28,32,36]` 自带 Indexer；其余层用 `max(s for s in … if s ≤ layer_id)` 复用最近前置源层的 KV / index（V attention.py:454-458；ckpt 实测：compressor×4、indexer×8、`indexer.wk`+`k_norm` 只在 4 个 KV 源层）。
- **压缩率只剩 1 和 2**（V4-Pro 是 4/128）：`compress_ratios[:40]` = 0×2（第 0、1 层）+ 2×18（2..19）+ 1×20（20..39）。`has_gate = ratio > 1`（V compressor.py:317）→ 第 20 层压缩器只有 `wkv` 没有 `wgate` ✓（ckpt 实测）；缓存每条只存 1 个向量 `state_dim = 2·head_dim`（:344），ratio=1 时无 score 半段。
- **Indexer**：`wq_b[4096,1280]`（index_n_heads 32 × index_head_dim 128）fp8 + `weights_proj[32,5120]` bf16 + 仅 KV 源层有 `wk[128,512]`/`k_norm[128]`；`index_topk=512`（V4-Pro 是 1024）。
- **Engram（n-gram 记忆表）只在第 1、14 层**：`embed[384,006,168 / 384,016,682 × 256]` F8_E4M3 + 每行 8 个 E8M0 scale（= 两表 196.61B 参数、196.6 GB/98.3 GB 字节），`wkv` in=`(max_ngram−1)·n_heads·head_dim` = 3·8·256 = **6144**、out=`H·(hc_mult+1)` = **25600**（S engram.py:2018-2025 ✓ 与 ckpt 形状一致），另有 `q_weight/k_weight[4,5120]` bf16。查表是 gather，每 token 只读 `(n−1)·n_heads = 24` 行。
- **mHC 同 V4-Pro，但没有 `hc_head`**：每层 `hc_attn/hc_ffn` 的 `fn[24, 20480]` fp32 + `base[24]` + `scale[3]`（hc_mult=4，Sinkhorn×20）；**ckpt 里没有任何 `hc_head_*` 张量**（与 V4-Pro 不同）。
- **MoE：384 路由专家 top-6 + 1 shared**（fp4 专家 / fp8 shared，`moe_intermediate 2304`），clamped SwiGLU（`swiglu_limit 10`）；每层都有 `gate.weight[384,5120]` bf16 + `gate.bias[384]` **和 `gate.bias_vl[384]`**（两个路由偏置，VL 双路）；**没有 hash-MoE**（与 V4-Pro 不同，全部 40 层都是计算路由）。
- **MTP ×3 = DSpark 草稿塔**：MoE 缩到 `dspark_n_routed_experts=128`、top-3；`mtp.0` 独有 `main_proj[5120,15360]`（15360 = 3×H，拼接 `dspark_target_layer_ids=[37,38,39]`）+ `main_norm`；`mtp.2` 独有 `norm[5120]` + `markov_head.embed/head[V,256]`（`dspark_markov_rank=256`）+ `confidence_head.proj[1,5376]`（5376 = H+256）。
- **量化字节口径**：fp8 权重块 **32×32**（V4-Pro 是 128×128）+ `expert_dtype=fp4`（打包 I8、每 32 参数一个 E8M0）；BF16 = norm/gate/compressor wkv·wgate/indexer wk·weights_proj/vision/aligner/embed/head；F32 = hc_*/attn_sink/gate.bias·bias_vl。
- **参数与字节对账**：96,085 个张量的字节 = **510,286,023,000 B**，`total_size` **diff 0**，120 个张量类逐类 diff 0；参数量按文本侧计 = **762.72B**（vision+aligner 另计 0.30B，字节已含在对账里）。
- **官方标称口径复现**：文本主干（40 层 + embed/head，**含** Engram 表）= 748.49B；**不含 Engram 查询表 196.61B** = **551.88B** ≈ 官方 "552B"；MTP/DSpark 14.23B、vision+aligner 0.30B 另计。激活（每 token 计算参数，Engram 表按 gather 不计）= **17.60B**（含 MTP 草稿；仅主干 16.79B）≈ 官方 "A18B"。
- **每 token 缓存（bf16 口径，fp8 折半）**：4 个 KV 源层的压缩 state = ratio-2 层 1024 B/token ×3 + ratio-1 层 1024 B/token = **4,096 B/token**；8 个 index 源层的 index 键（128 维/条，同层压缩率）= **1,664 B/token**；合计 ≈ **5.76 KB/token**（fp8 ≈ 2.9 KB）。对照 DeepSeek-V4-Pro 的 38,896 B/token：**再省 ×6.8**，全靠"只有 4 层存 KV、其余复用"。

## 推断（单一来源或命名约定）

- 官方 "552B" 的口径 = 主干不含 Engram 查询表（推导 551.88B，误差 0.02%）；官方未给分解。
- `gate.bias_vl` 用于图像/文本双路由偏置（命名 + 该模型是多模态；未见文档明说）。
- `markov_head` / `confidence_head` 属 DSpark 草稿打分（config `dspark_*` 字段 + 只在最后一个 MTP 层出现）。

## 未知 / 未支持

- **transformers 未支持 `deepseek_v41`**（2026-12-10 复查 main：无该 model 目录）→ ② 层锚点缺 T，本页所有行号只给 V/S。
- mHC 的 4 条残差流在塔顶**如何收回 H**：ckpt 无 `hc_head_*`，本次未在 vLLM/SGLang 里定到对应实现（V4-Pro 有 `hc_head`，V4.1 显然换了做法）。
- `ratio=1` 层的"压缩"语义：每 token 一条 state、无 `wgate` → score 半段是否复用上一层，未展开执行图核对。
- `candidate_source_layer_id=20 / candidate_topk_blocks=2048 / candidate_block_size=8` 的选块执行细节；Engram 哈希规则（`engram_hash` kernel）与两张表行数为何差 10,514。

## 概念区分（分析纪律）

- **模型架构**（本文）= 权重定义的计算：源层复用的两级压缩 KV（ratio 1/2）+ 独立 Indexer、Engram n-gram 记忆表、mHC 4 流双随机残差（无 hc_head）、384选6+1（带 bias_vl）、DSpark MTP×3。
- **推理执行图** = 框架实际执行：vLLM 把 compressor 做成独立 attention backend、Engram 表可放 pinned host / 跨 rank 池（SGLang `--engram-config`）；这些不改架构结论。
- **硬件执行** = kernel / 通信层（fp8·fp4 GEMM、Sinkhorn kernel、Engram 表放置与 peer read），不在本文件范围。
