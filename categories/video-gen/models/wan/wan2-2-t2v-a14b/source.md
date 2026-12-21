# Wan2.2-T2V (28.6B-A14B)

- HF 仓库: https://huggingface.co/Wan-AI/Wan2.2-T2V-A14B
- 发布日期: 2025-07-24（HF API createdAt）
- gated: False
- 参数量标称: 28.6B-A14B

## 参数量证据
- safetensors header: high_noise_model 6 分片 14.29B + low_noise_model 6 分片 14.29B = 28.58B
- README 说明 MoE 为高/低噪声双专家、每专家 14B 级；未写总量 → 总量取 header 和，激活 14B 取官方命名 A14B
