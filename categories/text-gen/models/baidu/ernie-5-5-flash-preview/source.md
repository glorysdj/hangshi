# ERNIE 5.5 Flash Preview

- 来源：https://huggingface.co/baidu/ERNIE-5.5-Flash-Preview（HF 创建 2026-11-23）
- 官方标称（README）：**280B total / 14B active per token**，1M 上下文；MXFP4 存储 + W4A8 QAT 推理
- 结构：`Ernie5_5_MoeForCausalLM`，43 层，h=4096，head_dim=512×64 heads（GQA kv_heads=1），
  MoE：`moe_intermediate_size=2048`、top-10 路由专家、首个 dense 层（first_k_dense_replace=1），vocab 201216
- config.json sha256 前缀：`e249f88ab157f4ba`
- 与已入库的 `ernie-5-5-flash-base`（2026-11-05）同骨干：Preview 是 Base 的 post-trained 版（README 明说
  "first post-trained model built on ERNIE 5.5 Flash Base"），官方按独立 repo 发布，按 preview 先例
  （tencent hy-preview / step-5-preview）单列一行
- 架构图：Raschka 图库未收录（404），figure=null
