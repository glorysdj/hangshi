# HunyuanImage-2.1 (17B)

- HF 仓库: https://huggingface.co/tencent/HunyuanImage-2.1
- 发布日期: 2025-09-05（HF API createdAt）
- gated: False
- 参数量标称: 17B

## 参数量证据
- safetensors header: dit/hunyuanimage2.1.safetensors = 17.43B（fp8 副本、refiner/distilled 另套权重不计）
- 官方 README :120 "A single- and dual-stream diffusion transformer with 17 billion parameters."
- 仓库根 config.json 仅为占位元数据（`{"model_name": ...}`），非架构 config → 不入库，manifest config=null（页面画虚线圈）
