# HiDream-E1 (17B)

- HF 仓库: https://huggingface.co/HiDream-ai/HiDream-E1-Full
- 发布日期: 2025-04-27（HF API createdAt）
- gated: False
- 参数量标称: 17B

## 参数量证据
- header：transformer 合计 17.1058B（HiDream 系列 e-grounded 编辑模型）

## config
config = transformer/config.json 🐻‍❄️
- MoE 旗标来源：label 无 -A token，但 config 明文 `num_local_experts` → gen_web_data `cfg_moe()` 自动置 moe；激活参数量官方无明文 → 空，不编。🐻‍❄️
