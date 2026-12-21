# Qwen3-ASR-1.7B

- 来源：HF `Qwen/Qwen3-ASR-1.7B`（官方），createdAt 2026-01-28 → date 2026-01-28（dateSource hf）。🐻‍❄️
- 是什么：Qwen3 语音识别族旗舰，音频编码器 + Qwen3 LLM 解码，52 语言/方言 ASR + 语言识别（README:16）。🐻‍❄️
- 参数量：命名「1.7B」指解码 LLM 规模（README 只给命名不给总量）；整仓模型量取 HF API `safetensors.parameters` BF16 = **2,349,217,408**（`model.safetensors.index.json` 2 shard，即 audio encoder + LLM 全模型）→ label 用 2.35B。🐻‍❄️
- config：`config.json`（model_type `qwen3_asr`，architectures Qwen3ASRForConditionalGeneration）——真架构 config。🐻‍❄️
- 热度：downloads 2,123,772 / likes 1,275（HF API，2026-12-16 读）。🐻‍❄️
- 周边未入库：Qwen3-ForcedAligner-0.6B（对齐工具，非 ASR 骨干）。🐻‍❄️
