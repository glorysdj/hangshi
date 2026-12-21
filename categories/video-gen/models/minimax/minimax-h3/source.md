# MiniMax-H3

- 来源：HF `MiniMaxAI/MiniMax-H3`（官方，license:other），createdAt 2026-07-28 → date 2026-07-28（dateSource hf）。🐻‍❄️
- 是什么：全模态生成模型——单流 diffusion transformer 直接生成**同步视频+音频**（tags: text-to-video / audio-video-generation / diffusers），不是文本 LLM。🐻‍❄️
- 参数量（官方明文 + header 对账一致）：README:151 明文「H3-Omni-Transformer is a **33B-parameter dense**, single-stream Transformer（约 13B 在 AdaLN 分支，推理可预计算缓存）」。🐻‍❄️
  - safetensors header 法：`transformer/` 14 shard Σprod(shape) = **33.1230B** ✓。🐻‍❄️
  - `transformer_ref/` 33.1230B 为同骨干另一份导出、不累加；`FL2VA/`、`Ref2VA/` 为两套 pipeline 副本（text_encoder 各 14 shard 单 shard 2.4662B，为 Qwen3-VL-32B 编码器，README:127 明文）与 audio_vae / video_vae 均按口径剔除。🐻‍❄️
- config：`transformer/config.json`（diffusers Transformer2DModel 风格：hidden 5376 / 50 层 / 56 头×128 / ffn 14336 / audio_in_channels 32）——真架构 config，非占位。🐻‍❄️
- 热度：downloads 6,145,931 / likes 7,357（HF API，2026-12-16 读）。🐻‍❄️
