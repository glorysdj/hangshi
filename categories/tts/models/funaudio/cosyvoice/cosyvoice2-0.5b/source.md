# CosyVoice2-0.5B

- 来源：HF `FunAudioLLM/CosyVoice2-0.5B`（官方），createdAt 2025-07-29 → date 2025-07-29（dateSource hf）。🐻‍❄️
- 是什么：阿里 FunAudioLLM 流式 TTS：LLM（语音 token LM）+ flow matching + hift 声码。🐻‍❄️
- 参数量：官方标称在命名里——README:59 明文「25hz CosyVoice2-**0.5B** released」（0.5B 指 LM 骨干）；权重为 `llm.pt`/`flow.pt`/`hift.pt`（无 safetensors，header 法不适用）→ totalB 0.5，flow/hift 附加模块无标称、不编。🐻‍❄️
- config：根 `config.json` = `{}` 占位（真结构在 `cosyvoice2.yaml`，非 JSON 不入库）→ config null，虚线描边。🐻‍❄️
- 热度：downloads 14,080 / likes 103（HF API，2026-12-16 读）。🐻‍❄️
- 周边未入库：Fun-CosyVoice3-0.5B-2512（下一代）、CosyVoice-BlankEN 组件仓。🐻‍❄️
