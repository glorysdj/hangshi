# Parakeet-TDT-0.6b-v3

- 来源：HF `nvidia/parakeet-tdt-0.6b-v3`（官方），createdAt 2025-08-04 → date 2025-08-04（dateSource hf）。🐻‍❄️
- 是什么：NVIDIA NeMo 多语言 ASR（fast-Conformer 编码器 + TDT 解码），25 欧洲语言。🐻‍❄️
- 参数量（明文 + header 一致）：README:789「600-million-parameter」、README:861「600 million model parameters」；`model.safetensors` HF API F32 = **627,057,286** ✓。🐻‍❄️
- config：`config.json`（architectures ParakeetForTDT，encoder_config/decoder_hidden_size 640）——真架构 config（HF transformers 导出）。🐻‍❄️
- 热度：downloads 547,110 / likes 1,343（HF API，2026-12-16 读）。🐻‍❄️
- 周边未入库：.nemo / .gguf 为同模型异格式副本。🐻‍❄️
