# PAN 2 (29B)

repo: https://huggingface.co/IFM/PAN2
config: transformer/config.json（diffusers 布局 PAN2Transformer3DModel）

尺寸 = 官方 README 明文 "The 29B-parameter MMDiT"；HF API 整仓求和 F32 4.483 + BF16 24.719 = 29.2B 对账。org=IFM（Institute of Foundation Models, MBZUAI，github ifm-ai/PAN2，arxiv:2611.38268），README tags world-model/world-simulation——产出为视频，按产出定类别归 video-gen（Animate 先例）。text encoder（Qwen3.5-9B）与 VAE（Wan2.2）各自仓，不计。
