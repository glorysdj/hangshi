# Hunyuan3D-2mini (0.6B)

- HF 仓库: https://huggingface.co/tencent/Hunyuan3D-2mini
- 发布日期: 2025-03-12（HF API createdAt）
- gated: False
- 参数量标称: 0.6B

## 参数量证据
- 官方 README 明文（HF raw README:42）："contains a 0.6B shape generator"
- header 前缀拆分 dit-v2-mini/model.fp16.safetensors：model.* = 0.3022+0.2518+0.005 ≈ 0.56B（文件总 1.9099 捆 image encoder 1.1365 + vae 0.21）

## config
仓根 config.json 是占位 stub → config=null 虚线圈
