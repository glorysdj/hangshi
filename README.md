# hangshi

整理所有开源模型的架构信息。🐻‍❄️

目标：把各家开源 LLM 的架构（结构、超参、设计决策）用统一的模板记录下来，方便横向对比。

## 目录结构

```
models/       每个模型家族一张架构卡片（按 templates/model-card.md 填写）
components/   跨模型的架构组件笔记（MoE、MLA、RoPE、滑窗注意力……）
templates/    统一模板
```

## 模型索引

> 卡片填好后再挂链接，不留死链。

| 模型家族 | 卡片 | 架构关键词 | 状态 |
|---|---|---|---|
| Llama | — | Transformer + GQA + RoPE + RMSNorm + SwiGLU | 待填 |
| Qwen | — | 待填 | 待填 |
| DeepSeek | — | MoE + MLA | 待填 |
| Mistral | — | 滑窗注意力 | 待填 |
| Gemma | — | 待填 | 待填 |
| Kimi | — | 待填 | 待填 |
| GLM | — | 待填 | 待填 |
| MiniMax | — | 待填 | 待填 |

> 索引会随填充进度更新；新增模型家族时在上表加一行即可。

## 约定

- 数据以官方技术报告 / config.json 为准，每张卡片末尾附来源链接。🐻‍❄️
- 不确定的数字标 `?`，不编造。
- 组件级设计（如 MLA、MoE 路由）单独放 `components/`，模型卡片里只引用。
