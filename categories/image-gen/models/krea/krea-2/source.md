# Krea 2

- 来源：HF `krea/Krea-2-Raw`（Krea 官方 org，createdAt 2026-06-18，dl 102.6k / likes 1716；gated=auto，权重公开需登录——cohere-transcribe 先例仍收）
- 入库日期：2026-12-28（第七波曾因「无官方权重」DROP Krea-2，本次官方仓已开 → dia 复核回收先例）
- 尺寸口径：HF API safetensors 求和 F32 0.32B + BF16 12.50B = 12.82B → label 12.8B
- Krea-2-Turbo 为同骨干加速导出，不出第二行（同骨干不累加先例）；Comfy-Org/Krea-2（dl 760 万）为转仓不收
- config：gated 仓 token 外 401 → config=null 虚线（flux-3-image-klein 先例）
