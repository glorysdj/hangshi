# hangshi

整理所有开源模型的架构信息。🐻‍❄️

目标：把各家开源 LLM 的架构资料（config、架构图、技术报告、卡片笔记）按模型归档，方便横向对比。

## 目录结构

```
models/<model>/        一个模型一个文件夹
  ├── architecture.webp   架构图（来源见下）
  ├── config.json         官方 HF config（经镜像抓取）
  └── card.md             架构卡片（按模板手写，逐步补）
data/manifest.json     模型索引（key / label / 图 / config 来源）
templates/model-card.md 卡片模板
tooling/scrape_gallery.py 抓取脚本，可重复运行增量更新
```

当前规模：**102 个模型**，102 张架构图，96 份 config.json（6 个缺失：3 个官方卡片未给链接、3 个 gated 无镜像，标在 `config-fetch-error.txt`）。🐻‍❄️

## 数据来源

- 架构图：[Sebastian Raschka — LLM Architecture Gallery](https://sebastianraschka.com/llm-architecture-gallery/)（© Ahead of AI，此处仅个人学习存档）🐻‍❄️
- config.json：HuggingFace 原链，经 hf-mirror / ModelScope 镜像抓取 🐻‍❄️
- 图库只覆盖新一代模型；Llama 2/3、Mistral 1 等老架构的图需要从 GitHub/知乎另行补 🐻‍❄️

## 更新方法

```sh
python3 -I tooling/scrape_gallery.py   # 重抓页面，增量下载，已存在的跳过
```

已填卡片：[DeepSeek V4-Pro](models/deepseek-v4-pro/card.md)

## 核心家族速查（gallery 内最新条目）

| 家族 | 条目 |
|---|---|
| DeepSeek | deepseek-v4-pro / deepseek-v4-flash / deepseek-v4-1-flash |
| Qwen | qwen3-8-27b / qwen3-8-flash-next-125b-a6b / qwen4-35b-a3b |
| Kimi | kimi-k3 / kimi-k2-7-code |
| GLM | glm-5-744b / glm-5-2 |
| MiniMax | minimax-m4-2-74t-a66b / minimax-m3-428b |
| Gemma | gemma-4-31b / gemma-4-26b-a4b |
| Mistral | mistral-large-4 / mistral-small-4 |

## 约定

- 数字只信官方报告 / config.json，卡片末尾附来源；拿不准标 `?`，不编造。🐻‍❄️
- 组件级设计（MLA、MoE 路由、MTP……）写进 `components/`，卡片只引用。🐻‍❄️
- 技术报告 PDF 不入库，只记链接（见下表）。🐻‍❄️

## 技术报告（只存链接）

| 模型 | 报告 |
|---|---|
| Kimi K3 | arXiv [2607.24653](https://arxiv.org/abs/2607.24653) |
| GLM-5 | arXiv [2602.15763](https://arxiv.org/abs/2602.15763) |
| DeepSeek V4 系 | 暂无官方 arXiv 报告（只有第三方分析），待官方发布后补链接 |
| Qwen3.8 / Qwen4 | 同上 |
| MiniMax M3 / M4 | 同上 |
