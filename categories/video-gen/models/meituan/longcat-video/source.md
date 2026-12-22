# LongCat-Video (13.6B)

repo: https://huggingface.co/meituan-longcat/LongCat-Video
config: dit/config.json

尺寸 = safetensors header 法，`dit/` 六分片求和 13.58B → 13.6B（blocks 13.538 + embedders/final_layer）。整仓另含 text_encoder/vae（不计，同 wan 口径）。美团官方 org meituan-longcat，family=meituan（与 text-gen/image-gen longcat 行一致）。lora/ 为蒸馏适配器不另计。
