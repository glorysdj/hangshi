# KittenTTS 2

- 来源：HF `KittenML/kitten-tts-2`（官方 org，createdAt 2026-09-30，dl 153k / likes 237，多语 voice-cloning TTS）
- 入库日期：2026-12-28（omni 九榜扫描波）
- 尺寸口径：README 明文「A 1.7B speech language model」；仓内 `lm/model.safetensors` 3.47GB(BF16)≈1.7B 吻合。
  cpp/decoder .pt、ternary/tl2 量化导出、vocoder 按多导出/剔除先例不计
- config：架构 config 在 `lm/config.json`（根 config.json 只是组件布局指针）→ 直链取 lm/config.json
