# <模型家族名>

> 复制本模板到 `models/<family>.md` 填写。数字以官方报告 / config.json 为准，来源写在末尾。

## 基本信息

| 项 | 值 |
|---|---|
| 参数量 | |
| 层数 (num_hidden_layers) | |
| 隐藏维度 (hidden_size) | |
| 注意力头数 (num_attention_heads) | |
| KV 头数 (num_key_value_heads) | |
| FFN 中间维度 (intermediate_size) | |
| 词表大小 (vocab_size) | |
| 最大上下文长度 | |

## 架构特征

- **注意力**：MHA / GQA / MQA / MLA / 滑窗 / 线性注意力？
- **位置编码**：RoPE / YaRN / ALiBi / NoPE？
- **归一化**：RMSNorm / LayerNorm？pre-norm 还是 post-norm？
- **激活函数**：SwiGLU / GeGLU / ReLU？
- **稀疏结构**：MoE（专家数、激活专家数、路由方式）/ Dense？
- **其他**：MTP、多 token 预测、注意力logit soft-capping、QK-Norm……

## 设计决策与演进

（这一代相对上一代改了什么、为什么）

## 各尺寸变体

| 变体 | 参数量 | 层数 | hidden | 头/KV头 | 上下文 |
|---|---|---|---|---|---|

## 来源

- 技术报告：
- config.json（HF 链接）：
