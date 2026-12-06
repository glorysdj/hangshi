---
name: matrix-calc
description: 在前向管线图/模型页里标注每一步矩阵计算的标准画法——GEMM [M,K]⊗[K,N]→[M,N]·2MNK、注意力三段、逐元素/广播、查表、MoE top-k 扇出、线性注意力常数 state。Use when 要给 excalidraw 管线图或模型页补「每步矩阵计算」的形状流动，或校验页面上的 FLOPs 口径。
---

# 矩阵计算画法（matrix-calc）

目的：让管线图每个模块盒多一行「矩阵：…」，把该步的张量乘法和 FLOPs 一眼读出来。
所有形状/数字必须与页面 forward rows 和 `tooling/derive_<model>.py` 同一套——图、页、脚本三处一致是本仓铁律。

## 记号约定

- GEMM：`[输入形状] ⊗ W[入→出] → [输出形状] · 2MNK`。batch 省略：M 写成 S（注明「B 省略」于图例或副标题一次即可）。
- 逐元素（σ / ⊙ / relu / 门控 / 注入）：标 `逐元素 · 无 matmul`，不计 FLOPs；需要时注明「逐元素合计 <0.1%」。
- 查表（embedding / PLE ngram）：标 `取行 · 无 GEMM`。
- 卷积（短 conv1d）：标 `depthwise conv k=4 · 2·S·C·4`，注明非 GEMM。

## 各结构的矩阵展开

| 结构 | 矩阵行写法 | FLOPs 口径 |
|---|---|---|
| 普通投影 | `[S,H] ⊗ W[H→N] → [S,N]` | `2·S·H·N`（×层数时写明 `×NL 层`） |
| 低秩（HC down/up） | `[S,X] → [S,r] → [S,X]` | `2·S·2·X·r`（X=4H 时注明） |
| Attention | 三段：`QKᵀ [S,D]⊗[D,KV]→[S,KV]` / softmax / `×V [S,KV]⊗[KV,D]→[S,D]` | 每头 `4·S·KV·D`（因果 prefill 用 `S̄=S/2`），×NH 头 |
| 稀疏注意力（QSA） | KV 位置写 `min(S̄,cap)`——封顶就是收益点，对照稠密写在证据栏 | `4·S·min(S̄,cap)·D×NH` |
| 打分 indexer | `[S,4×128] × 组k[S/4,128] → [S,S/4]` | `2·S·(S/4)·(4·128)` |
| 线性注意力 state | `state [heads,K,V]` 常数块；每步 `K×V GEMM ×heads` | `O(1)/步`；内存 `heads·K·V·dtype/层` |
| MoE 路由 | `[S,H] ⊗ [H,E] → softmax → topk → [S,k]` | 路由 GEMM 计，softmax/topk 忽略 |
| MoE 专家 | 每专家 `[S,H]⊗[H,I]→⊗[I/2,H]` ×(k+1) 分支 | 激活口径只数 k+1 个（A3B 来源） |
| 共享专家门 | `[S,H] → [S,1] · σ` | 忽略 |

## 排版规则（配 excalidraw-diagram 用）

- 矩阵行放盒内**最后一行**（放不下拆两行），前缀 `矩阵流：`——写成**完整形状链**：`输入[S,·]⊗权重[入→出]→中间[S,·]→…→输出[S,·] · 2MNK`，让读者一眼看到输入 shape 怎么变成输出 shape（先例：`[S,2048]⊗qkvz→[S,8192]→qk 16×128 ∥ vz 32×128`）。链太长就拆两行或把权重 shape 挪到上一行参数行。
- 一行放不下就换行，矩阵行最多占 2 行；放不下说明该步该拆成两个盒。
- 证据卡（右侧深色）最多加 1 行矩阵摘要，别挤掉实测数字。
- 符号统一：`⊗`=矩阵乘、`⊙`=逐元素乘、`×N 头/专家`=并行复制、`→`=形状变换。
- 加矩阵行后盒高 +1~2 行（fs11 行距 ~14px），下游元素整体下移——改坐标用 python json 脚本批量，内容手改。

## 自检

- 盒里 GEMM 的 M/N/K 与 config 字段一一对应（hidden_size、head_dim×heads、moe_intermediate…）。
- FLOPs 与页面「预填充/decode」卡合计对得上：`prefill ≈ 2·S·LIN + attn`，`decode ≈ 2N_act`。
- 每个 GEMM 都能在 transformers 源码找到对应 Linear（或注明融合/低秩）。
