# DeepSeek-V4-Pro (1.6T-A58B) · 架构证据链（source_evidence）

方法：四层证据交叉验证，**不下载权重**也能核对——
① 官方 config.json（本目录，sha256 `5fe4568d…`，抓自 `deepseek-ai/DeepSeek-V4-Pro/resolve/main/config.json`）
② 参考实现 forward 源码（transformers main）
③ checkpoint 张量名单 + **全部 64 个 shard 的 safetensors header 扫描**（只 Range 读 header，不读权重）：145,116 个张量，逐类汇总存 `header_scan.json`
④ 跨框架实现比对（vLLM + SGLang 均原生支持，含 CSA / mHC / hash-MoE / MTP / DSpark）

字节级对账：`tooling/derive_deepseek_v4_pro.py` 由 ①② 推导全部 145,116 张量字节数 = `metadata.total_size 864,704,792,696`，**diff 0**；带 `header_scan.json` 再跑一次可**逐类（98 个张量类）对账 diff 0**。

代码锚点（行号按此 commit 核对）：

```
T transformers @ed2cd1f4 (2026-12-08) models/deepseek_v4/modeling_deepseek_v4.py（1318 行）
  层类型/压缩率折叠 configuration_deepseek_v4.py:28-32（0/4/128 → sliding/CSA/HCA）· :144（CSA=4、HCA=128）· :262-275（compress_ratios→layer_types；前 num_hash_layers 层 → hash_moe）
V vLLM         @75b6ad67 (2026-12-08) vllm/models/deepseek_v4/：__init__.py:16-22 按平台分派 · nvidia/model.py DeepseekV4ForCausalLM · nvidia/mtp.py · nvidia/dspark.py · attention.py:137 Attention / :176 forward_mqa · compressor.py:262 DeepseekCompressor / :254 KVScoreLinear / :187 StateCache · sparse_mla.py:42 SparseMLABackend · nvidia/ops/*_cutedsl.py
S SGLang       @3d4f0658 (2026-12-08) sglang/srt/models/deepseek_v4.py:1010 MqaAttentionBase / :1464 MQALayer / :3317 DecoderLayerBase / :4003 Model / :4996 ForCausalLM · :78 import C4Indexer（实现在 srt/layers/attention/dsv4/indexer.py + dsv4/compressor.py）· deepseek_v4_mhc.py（融合 mHC）
```

## 已证实（config ∧ ckpt ∧ 源码 ∧ 跨框架）

- **61 层全部带 KV 压缩器**：`compress_ratios[0:61]` 给 128/4 交替 → HCA 31 层 + CSA 30 层（ckpt `attn.compressor.*`×61、`attn.indexer.*`×30 ✓）。config 里第 62 个 ratio（0）被 `layer_types[:n]` 截掉，对应 **MTP 层无压缩器**（ckpt `mtp.0.attn.*` 无 compressor/indexer ✓）。
- **MLA 家族的单 KV 头注意力 + 分组低秩输出**：`wq_a[1536,7168]`→`wq_b[65536,1536]`（128 头 × head_dim 512）、`wkv[512,7168]`（`num_key_value_heads=1`，广播到所有头 T:594）、`wo_a[16384,4096]`＝16 组 ×(4096→1024) 的 GroupedLinear（T:140,606-608）、`wo_b[7168,16384]`；`q_norm[1536]`（q_a 后的 RMSNorm）、`kv_norm[512]`、`attn_sink[128]` fp32（attention sink，T:610）。partial RoPE：`qk_rope_head_dim=64 / head_dim=512` = 0.125。
- **CSA（Compressed Sparse Attention）两段压缩**：compressor 每 `rate` 个 token 压成一条 KV；**CSA 用重叠双序列**（前一窗 Ca + 当窗 Cb）→ `projection_dim=(1+overlap)·head_dim=1024`、`ape[4,1024]` fp32；**HCA 非重叠** → `projection_dim=512`、`ape[128,512]`（T:452-489，docstring 给 4-token 分组示例）。压缩键 RoPE 用 `compress_rope_theta=160000`（+ YaRN factor 16），主注意力 `rope_theta=10000`（T configuration :286-296 注释）。
- **Indexer 只在 CSA 层**：独立轻量投影 `indexer.wq_b[8192,1536]`（`index_n_heads 64 × index_head_dim 128`）+ `weights_proj[64,7168]` 打分头 + **自己的小压缩器**（`wkv/wgate[256,7168]`、`ape[4,256]`、`norm[128]`）；打分 `weights·(index_n_heads^-0.5)` 后选 `index_topk=1024` 组（T:156-177,370-449；`select_topk_indices` 186）。`sliding_window=128` 是每层的滑窗分支。
- **mHC（manifold-constrained Hyper-Connections）取代普通残差**：`hc_mult=4` → 残差是 4×H=28672 宽的流；每层 `attn_hc`/`ffn_hc` 两组：把 4 流展平→UnweightedRMSNorm→`fn[24,28672]` 投影出 pre(4)/post(4)/comb(4×4)，`pre=sigmoid(·)+eps` 塌缩成 1 流进子层，子层输出 `post=2·sigmoid(·)` 注回 + `combᵀ @ residual` 混合（T:680-780、DecoderLayer:959-985）；`comb` 经 **Sinkhorn-Knopp 20 轮**（行列交替归一）约束成近似双随机矩阵（T:771-776）。塔顶 `hc_head_*`（fn[4,28672]）收回 H；层内 `input_layernorm`/`post_attention_layernorm` 是 fp32 RMSNorm（ckpt 名 `attn_norm`/`ffn_norm`）。
- **MoE：384 路由专家 top-6 + 1 shared**（fp4 专家 + fp8 shared，`moe_intermediate 3072`）；clamped SwiGLU：`gate.clamp(max=10)`、`up.clamp(±10)`（`swiglu_limit`，T:812-816,855-861）。路由 `scoring_func=sqrtsoftplus` → `topk(scores + e_score_correction_bias, 6)` → 权重按被选分数归一 × `routed_scaling_factor=2.5`（T:863-882）；**ckpt 不含 `e_score_correction_bias`**（推理期 bias=0，纯 noaux_tc 口径）✓
- **hash-MoE（前 3 层）**：`num_hash_layers=3` → `mlp_layer_types` 前 3 层为 `hash_moe`（T configuration:272-275），路由不靠计算而是查 **`gate.tid2eid [129280,6] I64`** 固定表（token id → 6 个专家 id），权重仍由 `gate.weight` 的分数 gather 归一（T:884-907）。ckpt 实测：`tid2eid`×3、`gate.bias`×58（hash 层没有 bias）✓
- **MTP 1 层**（`num_nextn_predict_layers=1`）：`e_proj[7168,7168]` + `h_proj[7168,7168]` + `enorm/hnorm/norm` + 自带 attn/MoE/双 mHC/hc_head，**无 compressor/indexer** ✓
- **参数与字节对账**：文本核心 + MTP = **1598.84B 参数**（≈官方 "1.6T"），fp8(1B)+fp4(0.5B) 混合 → **864,704,792,696 B**，与 `total_size` **diff 0**；98 个张量类逐类 diff 0。
- **每 token 缓存布局（bf16 口径，官方 fp8 折半）**：压缩器每条缓存只存 **1 个向量** `state_dim = 2·coff·head_dim`（= kv_state‖score_state；`coff = 1 + (compress_ratio==4)` → CSA 2048 维/每 4 token、HCA 1024 维/每 128 token；V compressor.py:207,351，且 :232-239 `MLAAttentionSpec` 注释 "only has one vector instead of K + V"）→ CSA 1024 + HCA 16 B/token，另 CSA 的 indexer 小压缩器（head=128、同 4:1）256 B/token ⇒ **38,896 B/token（bf16）≈ 19.4 KB（fp8）**；indexer 单项 **7,680 B/token**。（12-08 初稿曾写 23,288/1,920：把 state_dim 当成 projection_dim 少算一半，12-10 由 vLLM cache spec 纠正。）
- **跨框架**：vLLM `vllm/models/deepseek_v4/`（CSA 走 `sparse_mla.py` 的 FlashMLA/cute-DSL kernel、compressor 是独立 `AttentionBackend`+StateCache）；SGLang `srt/models/deepseek_v4.py` + `srt/layers/attention/dsv4/{compressor,indexer}.py` + `deepseek_v4_mhc.py`（融合 mHC）。

## 推断（单一来源或命名约定）

- **卡上 "A58B" 的确切口径**：按官方 config（top-6）推导激活 = **50.65B**（含 embed/lm_head；不含则 48.79B）。若按 top-8 计则 ≈58.7B —— 与 "A58B" 吻合，故标称很可能对应 top-8 或另含组件；官方未给分解。
- `tid2eid` 的生成规则（训练期产物，推理只查表）；`e_score_correction_bias` 训练期是否非零。

## 未知 / 未支持

- CSA 在 decode 阶段的 KV 选取细节（`select_topk_indices(deterministic=…)` 的运行时取值、跨层复用策略）——本次只核对权重与静态形状，未展开执行图。
- DSpark（vLLM `DSparkDraftModel` / SGLang `deepseek_v4_dspark.py`）在 V4-Pro 上的草稿接线：config 无 `dspark_*` 字段（那是 V4.1-Flash 的字段），本次不画进本页。

## 概念区分（分析纪律）

- **模型架构**（本文）= 权重定义的计算：单 KV 头 MLA + 分组低秩输出、CSA/HCA 两级 KV 压缩 + indexer、mHC 4 流双随机残差、hash-MoE、MTP。
- **推理执行图** = 框架实际执行：vLLM 把 compressor 做成独立 attention backend + StateCache、稀疏注意力走 FlashMLA/cute-DSL；SGLang 融合 mHC、compressor/indexer 落在 `layers/attention/dsv4/` —— 属执行图/内核层，不改架构结论。
- **硬件执行** = kernel / 通信层（fp8·fp4 GEMM、Sinkhorn kernel、压缩缓存布局），不在本文件范围。
