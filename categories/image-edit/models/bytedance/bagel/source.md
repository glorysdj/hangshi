# BAGEL MoT (14.6B-A7B)

- HF 仓库: https://huggingface.co/ByteDance-Seed/BAGEL-7B-MoT
- 发布日期: 2025-05-19（HF API createdAt）
- gated: False
- 参数量标称: 14.6B-A7B

## 参数量证据
- 官方 README 明文（HF raw README:54）："7B active parameters (14B total)"
- header：ema.safetensors = 14.6073B（language_model 双权重流 mlp + mlp_moe_gen + vit + vae）；ae.safetensors 0.0838B 另计

## config
config = 仓根 config.json（BagelForConditionalGeneration，含 llm_config/vit_config）
