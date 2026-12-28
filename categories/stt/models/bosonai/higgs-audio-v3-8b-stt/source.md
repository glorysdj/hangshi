# Higgs Audio v3 STT 8B

- 来源：HF `bosonai/higgs-audio-v3-8b-stt`（Boson 官方 org，createdAt 2026-03-30，dl 9.6k / likes 19）
- 入库日期：2026-12-28（omni 九榜扫描波；v3 同代尺寸分档，qwen3-asr 1.7b/0.6b 双档先例）
- 尺寸口径：HF API safetensors 整仓求和 BF16 8.906B → label 8.9B（命名 8b 与求和吻合）
- label 陷阱：仓名尾巴 "8B" 会被 TOTAL 左取成 8.0 → 旗舰 label 写作「Higgs Audio v3 STT (8.9B)」，小仓改「Small」
  （Qwen3-ASR Small 先例）
- config：根 config.json 200（HiggsAudio3Model）
- -v2 刷新仓（dl 91-112）热度太低不收
