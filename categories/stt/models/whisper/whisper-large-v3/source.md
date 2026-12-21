# Whisper large-v3

- 来源：HF `openai/whisper-large-v3`（官方），createdAt 2023-11-07 → date 2023-11-07（dateSource hf）。🐻‍❄️
- 是什么：OpenAI 多语言语音识别（ASR/翻译），encoder-decoder Transformer。🐻‍❄️
- 参数量（明文 + API header 一致）：README:481 表「large-v3 | 1550 M」；HF API `safetensors.parameters` F16 = **1,543,490,560** ✓（`model.safetensors` 单文件；`model.fp32-*` 副本与 pytorch_model.bin 不重复计）。🐻‍❄️
- config：`config.json`（d_model 1280 / encoder 32 层 / decoder 4 层 / 100 语言 token）——真架构 config。🐻‍❄️
- 热度：downloads 3,171,462 / likes 6,562（HF API，2026-12-16 读）。🐻‍❄️
- 周边未入库：whisper-large-v2（同尺寸旧代）、.en 单语版。🐻‍❄️
