# TRELLIS.2 (4B)

- HF 仓库: https://huggingface.co/microsoft/TRELLIS.2-4B
- 发布日期: 2025-12-01（HF API createdAt）
- gated: False
- 参数量标称: 4B

## 参数量证据
- 官方 README 明文（HF raw README:20）："large-scale flow-matching transformer (4 Billion parameters)"
- header 交叉验证：3 个 flow DiT（ss_flow / img2shape / imgshape2tex）各 1.2923B = 3.88B ≈ 4B；enc/dec（next_dc 0.35×2 + 0.47×2）另计

## config
config = 官方 ckpt 侧车 json（TRELLIS 自有格式，取 ss_flow_img_dit_1_3B_64_bf16.json）
