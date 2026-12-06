# Qwen3.8-Flash-Next (125B-A6B) · 架构证据链

方法（四层证据，同 Qwen4-35B-A3B 先例）：
① 官方 config.json（本目录，sha256 前缀 `889658f2`，hf-mirror `Qwen/Qwen3.8-Flash-Next`，2026-12-06 抓）
② 参考实现 forward 源码（transformers main）
③ checkpoint 张量名单 + safetensors header 抽样（`model.safetensors.index.json` 1658 个张量；shard 1 HTTP Range 读 header 实测 shape/dtype；**不下载权重**）
④ 跨框架实现比对（vLLM / SGLang）

## 代码锚点

```
T transformers @cff9901b (2026-12-04) src/transformers/models/qwen4_exp/modeling_qwen4_exp.py（2803 行）
V vLLM         @f7a4f898 (2026-12-06) vllm/models/qwen4_exp/：nvidia|amd|xpu model.py+mtp.py · common/hyperconnection.py · qsa_indexer.py · ngram_embedding.py · ple.py
S SGLang       @37c6b4cf (2026-12-03) sglang/srt/models/qwen4_exp.py（+ _mtp / _ple_table）
```

与 Qwen4-35B-A3B 的关系：**同一 `qwen4_exp` 架构家族**（Qwen4 在 transformers 叫 `qwen4_moe`，实现同构）；本页差异只在超参规模与 ngram 词表基数。

## 已证实（多源交叉 ∧）

- **规模与层型**：H=2560 · L=48（`layer_types`：每 4 层 1 个 full_attention → NF=12 QSA + NL=36 GDN）· head_dim 256 · NH 24 / NKV 2 · partial RoPE 0.25（64/256，θ=1e7）· output_gate sigmoid · ctx 262144 · vocab 248320 untied。①②③ 一致。
- **GDN**：`in_proj_qkv [10240,2560]`、`in_proj_z [6144,2560]`、`in_proj_a/b [48,2560]`、`out_proj [2560,6144]`、`conv1d [10240,1,4]` 实测（shard1 header）；NKL16×KDL128、NVL48×VDL128、K4。state 48×128×128 bf16 = 1.5MB/层。
- **QSA**：`indexer.index_qk_proj [640,2560]`（4q+1k×128）· compress ratio 4 · budget 2048 tok = Top-512 组；index 中每 full 层带 indexer 三件套 ✓
- **Hyper-Connections（4 流）**：`hc_count 4`、**`hc_lowrank 320`**（Qwen4 是 256）→ 残差 4×H=10240 贯穿全塔；每层两组 GatedResidual；实测 `down [320,10240]`、`up [10240,320]`、`inject [4,10240]`、`hc_norm [10240]`；塔顶 mixer 无 inject。**无独立 input/post/final norm**（index 不存在）✓
- **MoE**：**E=512 · top-10 + 1 共享**（Qwen4 是 256/8）· moe_inter=640=H/4 · shared_inter=640 · `experts.gate_up_proj [512,1280,2560]` 3D 融合张量 ✓ 每层
- **PLE 素数哈希表**：仅第 2 层（`ple_layer_ids=[2]`，1-based → ckpt layers.1）· ngram_size 3 · heads_per_ngram 8 → 16 头 · 每头词表 = ≥**20,000,000** 的连续素数（Qwen4 基数是 1e7）→ 表行数 320,001,536（pad 128）· 维度 2560/16=160 → **51.2B 参数 / 102.4GB**，存 128 个 shard（仅 layers.1）；每 token 只读 16 行 = 5KB。
- **字节级对账 diff 0**：`tooling/derive_qwen38.py` 推导全部 1658 张量字节 = ckpt `total_size` 359,999,963,128（bf16 → 180.0B）。拆解：文本塔 core 125.74B + PLE 表 51.20B + MTP 2.61B + vision 0.45B。
- **命名口径**：卡上 "125B" = 文本塔 core（不含 PLE 表/vision/MTP）；"A6B" = 激活线性项不含 embed/lm 查表（6.03B；含查表 7.31B）。与 Qwen4（35B-A3B 不含 20.5B ngram 表）同规则。
- **KV/状态**：每 token KV 2·NKV·HD·2B×12 层 = 24.0KB + 压缩组缓存 768B；GDN state 36 层 ≈ 56.1MB/序列 + conv 窗 2.2MB（常数）。

## 推断（单一来源或命名约定）

- MTP（config `mtp{hybrid,1 层,full_attention}` + ckpt `mtp.*`）：架构同主体层（含双 HC+mixer，2.61B）；transformers 不加载，vLLM 有 `nvidia/mtp.py`、SGLang 有 `_mtp` —— 投机解码路径按框架实现推断。
- vision 塔（27×1152，0.45B）与文本侧 mrope [11,11,10]：多模态全栈存在，本页不解剖。

## 未知 / 未支持

- 官方技术报告未见（模型卡与 config 为准）；训练细节、PR 数值（index 全 BF16）不涉及。
- 2026-12-06 检索：vLLM/SGLang 均以 `qwen4_exp` 注册本架构（architectures=Qwen4ExpForConditionalGeneration），未见针对该检查点的专用分支。

## 概念区分

- **模型架构** = 本页解剖（QSA/GDN 双轨 + 4 流 HC + PLE 旁路 + 512 专家 MoE）。
- **推理执行图** ≠ 架构：vLLM/SGLang 的 HC Triton kernel、PLE pinned-host 表、NVFP4 KV 属执行层。
- **硬件执行** ≠ 前两者。
