# F5-TTS (v1 Base)

- 来源：HF `SWivid/F5-TTS`（官方），createdAt 2024-10-07 → date 2024-10-07（dateSource hf）。🐻‍❄️
- 是什么：流匹配 zero-shot TTS（DiT + BigVGAN），E2-TTS 的 fairytaler 版。🐻‍❄️
- 参数量：README 无明文；safetensors header 法 `F5TTS_v1_Base/model_1250000.safetensors`（EMA 权重）= **337,096,836** → totalB 0.337（论文口径 ~336M 吻合）。`F5TTS_Base/model_1200000.safetensors` 为初代同量级变体，取 v1。🐻‍❄️
- config：仓库无架构 config.json（结构在训练 yaml 与代码里）→ config null，虚线描边。🐻‍❄️
- 热度：downloads 1,040,011 / likes 1,232（HF API，2026-12-16 读）。🐻‍❄️
- 同波 DROP：ChatTTS（`2Noise/ChatTTS`，无 safetensors、README 无精确参数量明文）、fish-speech-1.5（无明文、仅 .pth）、SenseVoiceSmall（README:123 只有「与 Whisper-Small 参数量相近」类比，无精确值）。🐻‍❄️
