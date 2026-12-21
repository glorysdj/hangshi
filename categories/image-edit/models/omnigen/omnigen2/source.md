# OmniGen2 (7.8B)

- HF 仓库: https://huggingface.co/OmniGen2/OmniGen2
- 发布日期: 2025-06-06（HF API createdAt）
- gated: False
- 参数量标称: 7.8B

## 参数量证据
- header 分目录求和：mllm 3.7546 + transformer 3.9671 + vae 0.0838 = 7.8055B
- HF API safetensors.parameters 只索引 transformer 3,967,161,400（与 header 单目录一致）

## config
config = transformer/config.json（图像解码 MMDiT；mllm 侧另有 mllm/config.json）
