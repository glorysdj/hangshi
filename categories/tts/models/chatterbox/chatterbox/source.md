# Chatterbox

- 来源：HF `ResembleAI/chatterbox`（官方），createdAt 2025-04-24 → date 2025-04-24（dateSource hf）。🐻‍❄️
- 是什么：Resemble AI 开源 TTS：T3（Llama 骨干文本→音频 token）+ S3Gen（token→音频）+ VE（水印对齐）。🐻‍❄️
- 参数量（明文 + header 对账）：README:77-79 表「Chatterbox | 500M」、README:93「0.5B Llama backbone」；safetensors header 法骨干 `t3_cfg.safetensors` = **532,405,248**（其中 tfmr 503.4M ✓ 对上 500M 明文）。🐻‍❄️
  - 按口径剔除音频侧模块：`s3gen.safetensors` 264.0M（speech tokenizer 123.7 + flow 112.5 + mel2wav 20.8 + speaker_encoder 6.9）、`ve.safetensors` 1.4M——同 MiniMax-H3 剔 VAE/编码器的口径。🐻‍❄️
- config：仓库无架构 config.json（只有 tokenizer json）→ config null，虚线描边。🐻‍❄️
- 热度：downloads 4,153,330 / likes 1,971（HF API，2026-12-16 读）。🐻‍❄️
- 周边未入库：chatterbox-turbo / nano / Multilingual 语言包与加速版。🐻‍❄️
