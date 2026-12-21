# MiniMax-H3-Image

- 来源：HF `MiniMaxAI/MiniMax-H3-Image`（官方），createdAt 2026-11-03 → date 2026-11-03（dateSource hf）。base_model = MiniMaxAI/MiniMax-H3（tags 明文 finetune）。🐻‍❄️
- 是什么：H3 骨干的图像生成/编辑微调（tags: text-to-image / image-editing），蒸馏到 6 步采样（README:69）。🐻‍❄️
- 参数量（官方明文 + header 对账一致）：README:115 明文「**Diffusion transformer: 33.1B parameters**, a dense single-stream transformer with 50 [layers]」。🐻‍❄️
  - safetensors header 法：`transformer/` 12 shard Σprod(shape) = **33.1226B** ✓。🐻‍❄️
  - text_encoder（Qwen3-VL 编码器 14 shard）、vae、`transformer_diffusers/`（同骨干 diffusers 布局副本）、`pdd_fused_heads.safetensors`（推理加速融合头）按口径剔除。🐻‍❄️
- config：`transformer/config.json`（hidden 5376 / 50 层 / 56 头×128 / ffn 14336——与 H3 同骨干）——真架构 config。🐻‍❄️
- 热度：downloads 1,057,929 / likes 1,661（HF API，2026-12-16 读）。🐻‍❄️
- 未入库周边：`MiniMaxAI/MiniMax-H3-Image-PE`（prompt enhancer，非生成骨干）。🐻‍❄️
