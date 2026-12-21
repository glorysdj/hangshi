# GLM-Image (17B)

- HF 仓库: https://huggingface.co/zai-org/GLM-Image
- 发布日期: 2026-01-08（HF API createdAt）
- gated: False
- 参数量标称: 17B

## 参数量证据
- safetensors header: transformer 6.93B + vision_language_encoder 10.12B = 17.04B
- 官方 README :37/:38 自回归模型 "9B-parameter" + 扩散解码器 "7B-parameter"（9+7≈16B 为官方口径，header 17.04B 为实际权重和）
