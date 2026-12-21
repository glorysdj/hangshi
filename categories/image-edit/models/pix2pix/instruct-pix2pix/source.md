# Instruct-Pix2Pix (0.86B)

- HF 仓库: https://huggingface.co/timbrooks/instruct-pix2pix
- 发布日期: 2023-01-20（HF API createdAt）
- gated: False
- 参数量标称: 0.86B

## 参数量证据
- header：unet fp32 单文件 0.8595B（仓内 fp32+fp16 两份，总 1.719B 不重复计）
- HF API safetensors.parameters = 859,532,484 (F32) 与 header 一致

## config
config = unet/config.json（SD 2.1 UNet，pix2pix 微调）
