# DeepSeek V4-Pro

> 数字全部来自同目录 `config.json`（HF: deepseek-ai/DeepSeek-V4-Pro），个别规模数字来自图库标注，均标来源。官方 arXiv 报告尚未发布。

## 基本信息

| 项 | 值 |
|---|---|
| 参数量 | 1.6T 总 / 49B 激活（约 3.1%，图库标注） |
| 层数 | 61（+1 MTP 层） |
| 隐藏维度 | 7168 |
| 注意力头数 | 128，head_dim 512 |
| KV 头数 | 1（配 q_lora_rank 1536 / o_lora_rank 1024 的低秩投影 → MLA 系） |
| FFN（MoE 中间维） | 3072 / 专家 |
| 词表 | 129280 |
| 最大上下文 | 1,048,576（1M，YaRN factor 16，原 65536） |

## 架构特征

- **注意力**：MLA 衍生的压缩稀疏注意力（图库称 CSA/HCA）。config 证据：KV 头数 1 + q/o 低秩秩（`o_lora_rank` 是 V4 新增，输出投影也低秩化）；per-layer `compress_ratios`（前 3 层 128:1，中段 4:1 与 128:1 交替，末层 0）+ `sliding_window 128`。🐻‍❄️
- **稀疏注意力索引器**：`index_n_heads 64 / index_head_dim 128 / index_topk 1024`——每层用轻量索引器选 top-1024 token 参与注意力（DSA 一脉）。🐻‍❄️
- **位置编码**：RoPE θ=10000，YaRN×16；`qk_rope_head_dim 64`（head_dim 512 中仅 64 维旋转，87.5% 不旋转）；压缩缓存另用 `compress_rope_theta 160000`。🐻‍❄️
- **归一化**：RMSNorm（eps 1e-6）。🐻‍❄️
- **激活**：SiLU/SwiGLU，带 `swiglu_limit 10.0`（上限截断）。🐻‍❄️
- **MoE**：384 路由专家，每 token 激活 6 + 1 共享；路由 `noaux_tc`（aux-loss-free）+ `sqrtsoftplus` 打分，`routed_scaling_factor 2.5`；前 `num_hash_layers 3` 层用哈希路由（图库）；专家权重 fp4。🐻‍❄️
- **超连接**：`hc_mult 4 / hc_sinkhorn_iters 20`——manifold-constrained hyper-connections（mHC），残差加宽 4 路 + Sinkhorn 归一。🐻‍❄️
- **MTP**：`num_nextn_predict_layers 1`（MTP-1）。🐻‍❄️
- **Dense 层？**：config 无 `intermediate_size`/`moe_layer_freq`，推断全部 61 层走 MoE——未见官方确认，存疑。🐻‍❄️

## 设计决策与演进（相对 V3）

- KV 压缩从 MLA 单一低秩 → CSA/HCA 分层压缩比缓存（百万上下文可行性的关键）。🐻‍❄️
- 输出投影加入低秩（V3 只有 q_lora_rank）。🐻‍❄️
- 残差升级为 mHC（V3 是普通残差）。🐻‍❄️
- 路由从 sigmoid+aux-free 演进为 sqrtsoftplus 打分 + 前 3 层哈希路由。🐻‍❄️
> 以上对比基于图库卡片标注，官方报告未出，细节待证。

## 各尺寸变体

| 变体 | 总参/激活 | 备注 |
|---|---|---|
| V4-Pro（本卡片） | 1.6T / 49B | config 已存 |
| V4-Flash | ? | 见 models/deepseek-v4-flash/ |
| V4.1-Flash | ? | 见 models/deepseek-v4-1-flash/ |

## 来源

- config.json：https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro/blob/main/config.json
- 架构图与卡片标注：Raschka LLM Architecture Gallery（deepseek-v4-pro）
- 第三方分析（非官方，仅参考）：arXiv 2611.14051（V4-Flash KV 复用案例）
- 官方报告：暂无，待发布后补链接
