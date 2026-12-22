# LTX-2.3 (21B)

repo: https://huggingface.co/Lightricks/LTX-2.3
config: 根目录无 config.json（单文件 pipeline，同 Moshi 先例）→ null 虚线

尺寸 = safetensors header 法（ltx-2.3-22b-dev.safetensors，46.15GB 单文件）按张量前缀聚合：骨干 `model.*` = 21.005B → 21B；`vae` 0.726 + `audio_vae` 0.053 + `vocoder` 0.129 + `text_embedding_projection` 1.156 按剔除先例不计。官方文件名标称 22b，取 header 实测（同 Wan2.2 双专家实测口径）。distilled 为同骨干蒸馏、upscaler 另模块，均不另计。上一波 DROP（无参数证据）现以 header 法实锤回收。
