# ZONOS3 Small

- 来源：HF `Zyphra/ZONOS3-Small`（官方 org，createdAt 2026-12-17，dl 91.9k / likes 278，MoE 音频-语言模型）
- 入库日期：2026-12-28（omni 九榜扫描波；zonos3-mini 的尺寸分档 sibling，同 MiniCPM5/Nanbeige 分档先例）
- 尺寸口径：README 明文「61 billion total parameters and 3.9 billion active」（256 experts、8 active、
  48 层 Gated DeltaNet+global attention latent-MoE）；HF API safetensors 整仓求和 F32 0.11B + BF16 61.38B = 61.49B ≈ 61B 双证吻合
  （仓内 gguf/backbone 与 lm/ 子目录为同骨干导出，API 求和未重复计入，label 取 61.5B）
- config：根 config.json 200（Zonos3SmallForConditionalGeneration）
