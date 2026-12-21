# Step-Video-T2V (30B)

- HF 仓库: https://huggingface.co/stepfun-ai/stepvideo-t2v
- 发布日期: 2025-02-14（HF API createdAt）
- gated: False
- 参数量标称: 30B

## 参数量证据
- safetensors header: transformer 6 分片合计 = 29.34B；HF API safetensors.parameters = 29.34B（一致）
- 官方 README :60 "30 billion parameters"；step_llm（UMM 组件）不计入视频 DiT
