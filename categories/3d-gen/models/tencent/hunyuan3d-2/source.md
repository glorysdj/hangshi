# Hunyuan3D-2 (1.1B)

- HF 仓库: https://huggingface.co/tencent/Hunyuan3D-2
- 发布日期: 2025-01-20（HF API createdAt）
- gated: False
- 参数量标称: 1.1B

## 参数量证据
- header 按张量名前缀拆分 hunyuan3d-dit-v2-0/model.fp16.safetensors（总 2.464B）：DiT model.* = 0.6045(double)+0.5037(single)+0.005 ≈ 1.11B
  捆包部分：conditioner.main_image_encoder 1.1365B + vae 0.21B（不计入 backbone）
- 官方明文交叉：Hunyuan3D-2mini README:42 "previous 1.1B one"（指 dit-v2-0）

## config
仓根 config.json 是 38B 占位 stub（{"Name":["Hunyuan3D-2"]}），不收录 → config=null 虚线圈
