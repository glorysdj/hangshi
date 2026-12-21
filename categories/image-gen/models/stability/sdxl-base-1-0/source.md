# SDXL Base 1.0 (2.6B)

- HF 仓库: https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0
- 发布日期: 2023-07-25（HF API createdAt）
- gated: False
- 参数量标称: 2.6B

## 参数量证据
- safetensors header: unet/diffusion_pytorch_model.safetensors = 2.567B（fp16 副本、text encoder、VAE 不计）
- 全 pipeline 单文件 sd_xl_base_1.0.safetensors = 3.469B（含 text encoder + VAE，不作模型尺寸）
- HF API safetensors.parameters = 2.57B（unet 骨干）
