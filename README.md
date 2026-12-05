# 行什 hangshi

<img src="web/logo.png" alt="行什" width="72">

整理所有开源模型的架构信息。🐻‍❄️

按 **category → 家族 → 模型** 三级组织：目前只有 text-generation，后续扩 image/video/3D/world/TTS/ASR。

## 目录结构

```
categories/<category>/
  models/<family>/<model>/
    ├── architecture.webp   架构图
    ├── config.json         官方 config（镜像抓取）
    └── card.md             架构卡片（逐步补）
  data/manifest.json        该 category 的模型索引
MODELS.md                   全量清单（脚本自动生成）
templates/model-card.md     卡片模板
components/                 跨模型组件笔记（MLA、MoE 路由……）
tooling/                    抓取/更新/清单生成脚本
.github/workflows/          每周自动更新
```

已填卡片：[DeepSeek V4-Pro](categories/text-gen/models/deepseek/deepseek-v4-pro/card.md)

## 定时更新（HF / ModelScope）

三层机制：

1. **GitHub Actions 自动**（主）：每周一 03:30 UTC 跑 `update-models.yml` —— 重抓图库发现新模型、逐模型比对上游 config 的 sha256（变了才重下，hf-mirror → ModelScope 兜底）、重新生成 MODELS.md，有变化就自动 commit push。🐻‍❄️
2. **本地手动**：`python3 -I tooling/update_configs.py`（只更新有变化的 config）；`python3 -I tooling/scrape_gallery.py`（发现图库新模型）。🐻‍❄️
3. **本地定时（备用）**：crontab 示例，国内网络跑 update_configs 更快：🐻‍❄️
   ```
   0 10 * * 1 cd ~/workspace/github/hangshi && python3 -I tooling/update_configs.py
   ```

已知缺口：6 个模型 config 拿不到（Reflection/Soofi/Step gated 无镜像；Datology/GLM-5.4/MiniMax-M4 官方未放链接），记录在各自 `config-fetch-error.txt`，脚本每轮会自动重试 gated 的。🐻‍❄️

## 路线图（category）

| category | 状态 | 来源候选 |
|---|---|---|
| text-gen | ✅ 102 模型 | Raschka LLM Architecture Gallery |
| image-gen | 待建 | 待调研图库（如 nathan bering 的 diffusion 汇总 / HF 各模型 config） |
| video-gen | 待建 | 同上 |
| 3D-gen | 待建 | |
| world | 待建 | |
| TTS / ASR | 待建 | HF config 直接可抓（Whisper/CosyVoice 系） |

每个新 category 复制 `categories/text-gen/` 的骨架 + 写对应抓取脚本即可，`gen_models_md.py` 会自动把它并入 MODELS.md。🐻‍❄️

## text-gen 数据来源

- 架构图：[Sebastian Raschka — LLM Architecture Gallery](https://sebastianraschka.com/llm-architecture-gallery/)（© Ahead of AI，个人学习存档）🐻‍❄️
- config.json：HuggingFace 原链，经 hf-mirror / ModelScope 抓取 🐻‍❄️
- 图库只收 2025 底后的新架构；Llama 2/3、Mistral v1 等经典架构待另建条目 🐻‍❄️

## 约定

- 当前优先级：确认模型清单 + 抓全 config；技术报告等以后再说。🐻‍❄️
- 数字只信官方 config / 报告，卡片末尾附来源；拿不准标 `?`，不编造。🐻‍❄️
- 组件级设计写进 `components/`，卡片只引用。🐻‍❄️
