# Kokoro-82M

- 来源：HF `hexgrad/Kokoro-82M`（官方），createdAt 2024-12-26 → date 2024-12-26（dateSource hf）。🐻‍❄️
- 是什么：轻量开源 TTS（StyleTTS2 系 StyleTTS 架构 + ISTFTNet 声码）。🐻‍❄️
- 参数量：README:9 明文「an open-weight TTS model with **82 million parameters**」；权重只有 `kokoro-v1_0.pth`（无 safetensors，header 法不适用）→ totalB 0.082（label 写成 (0.08B) 让 TOTAL 正则可解析）。🐻‍❄️
- config：`config.json`（istftnet / hidden_dim 512 / max_conv_dim 512 等结构超参）——真架构 config。🐻‍❄️
- 热度：downloads 13,986,562 / likes 7,523（HF API，2026-12-16 读）。🐻‍❄️
- 周边未入库：v1.1-zh / ONNX / MLX 为语言变体与格式副本。🐻‍❄️
