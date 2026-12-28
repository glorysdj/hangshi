# Supertonic 3

- 来源：HF `Supertone/supertonic-3`（Supertone 官方 org，createdAt 2026-05-06，dl 190.7k / likes 1075，端侧多语 TTS）
- 入库日期：2026-12-28（omni 九榜扫描波）
- 尺寸口径：README 明文「At about 99M parameters across the public ONNX assets」→ label 0.1B（kokoro 0.08B 小数口径先例）；
  权重仅 ONNX（vector_estimator 0.26GB + vocoder 0.10GB）
- config：根 config.json 是 `{"model_name","model_type":"onnx"}` 占位（HunyuanVideo 占位先例）→ config=null 虚线
