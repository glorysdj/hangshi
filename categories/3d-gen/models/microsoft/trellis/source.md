# TRELLIS (1.6B)

- HF 仓库: https://huggingface.co/microsoft/TRELLIS-image-large
- 发布日期: 2024-12-02（HF API createdAt）
- gated: False
- 参数量标称: 1.6B

## 参数量证据
- safetensors header 逐文件求和（Range 只读 header）：ckpts/ 8 个文件 = 1.6406B
  其中 ss_flow_img_dit_L 0.5597 + slat_flow_img_dit_L 0.6004（两段 flow DiT），enc/dec 共 0.4805
- 无官方明文参数量（README 无数字），以 header 实测为准

## config
config = 官方 ckpt 侧车 json（TRELLIS 自有格式 {"name","args"}，非 diffusers config；取 ss_flow_img_dit_L_16l8_fp16.json）
