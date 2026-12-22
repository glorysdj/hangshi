# Ideogram 4.6 dev (9.3B)

repo: https://huggingface.co/ideogram-ai/Ideogram-4.6-dev
config: 不可取（gated=auto，resolve 需登录同意 → config 记 null，同 flux 先例）

尺寸 = HF API safetensors.parameters BF16 求和 9.282B → 9.3B。官方 org ideogram-ai；主仓 created 2026-12-01（-Comfy 导出仓 12-07 dl 50万但 safetensors 元数据缺失，取主仓 API 求和）。榜单 pipeline_tag=image-to-image，Ideogram 以文生图为本业 → image-gen。
