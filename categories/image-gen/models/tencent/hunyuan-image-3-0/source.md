# HunyuanImage-3.0-Instruct (80B-A13B)

- HF 仓库: https://huggingface.co/tencent/HunyuanImage-3.0-Instruct
- 发布日期: 2025-09-25（HF API createdAt）
- gated: False
- 参数量标称: 80B-A13B

## 参数量证据
- 官方 README :121 "64 experts and a total of 80 billion parameters, with 13 billion activated per token"
- safetensors header 32 分片合计 = 83.01B（含 reprompt/vision_language_encoder 组件）→ 标称取官方明文 80B-A13B
