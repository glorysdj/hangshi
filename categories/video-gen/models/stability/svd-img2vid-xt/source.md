# SVD-XT (1.5B)

- HF 仓库: https://huggingface.co/stabilityai/stable-video-diffusion-img2vid-xt
- 发布日期: 2023-11-20（HF API createdAt）
- gated: False
- 参数量标称: 1.5B

## 参数量证据
- safetensors header: unet/diffusion_pytorch_model.safetensors = 1.525B（fp16 副本不计）
- HF API safetensors.parameters = 1.52B；单文件 svd_xt.safetensors 2.39B 为含 image decoder 的合并导出
