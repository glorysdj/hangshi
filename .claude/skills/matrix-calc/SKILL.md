---
name: matrix-calc
description: 在前向管线图/模型页里标注每一步矩阵计算的标准画法——GEMM 名[形状]⊗Wᵀ[乘序]→名[形状] + FLOPs=2·M·N·K 全式、注意力三段、逐元素/广播、查表、MoE top-k 扇出、线性注意力常数 state。Use when 要给 excalidraw 管线图或模型页补「每步矩阵计算」的形状流动，或校验页面上的 FLOPs 口径。
---

# 矩阵计算画法（matrix-calc）

目的：让管线图每个模块盒多一行「矩阵流」，把该步的张量乘法和 FLOPs 一眼读出来。
所有形状/数字必须与页面 forward rows 和 `tooling/derive_<model>.py` 同一套——图、页、脚本三处一致是本仓铁律。

## 记号约定

- GEMM：`名字[形状] ⊗ 矩阵名ᵀ[乘序形状] → 名字[形状]`，行尾另起 `FLOPs = 2·M·N·K`（M=行数 N=出维 K=入维；每个乘加记 2 次浮点操作）`。**链上每个矩阵都要有名字和 shape**（含中间量 q/k/v/scores/A/state/m…）；转置的操作数标 `ᵀ`，shape 写**乘法序**（`x[B,S,2048]⊗W_kᵀ[2048,512]→ k[B,S,512]`——ckpt 存 [out,in]=[512,2048]，`W_kᵀ` 即右乘操作数，与存储严格对应不玩文字转置）。**B、S 一律保留为符号**（2026-12 定）：矩阵流行不写「B 省略」，也不把 B/S 代入具体数字（`[1,4096]` 这种数值代入禁止；decode 模式 S=1 例外）。
- 逐元素（σ / ⊙ / relu / 门控 / 注入）：标 `逐元素 · 无 matmul`，不计 FLOPs；需要时注明「逐元素合计 <0.1%」。
- 查表（embedding / PLE ngram）：标 `取行 · 无 GEMM`。
- 卷积（短 conv1d）：标 `depthwise conv k=4 · 2·S·C·4`，注明非 GEMM。

## 各结构的矩阵展开

| 结构 | 矩阵行写法 | FLOPs 口径 |
|---|---|---|
| 普通投影 | `x₁[S,H] ⊗ W_qᵀ[H,N] → q[S,N]` | `2·S·H·N`（×层数时写明 `×NL 层`） |
| 低秩（HC down/up） | `x₄[S,X]⊗W_downᵀ[X,r]→g[S,r]⊗W_upᵀ[r,X]→G` | `2·S·2·X·r`（X=4H 时注明） |
| Attention | 三段：`Q[S,D]⊗K_selᵀ[D,KV]→scores[S,KV]` / softmax→A / `A[S,KV]⊗V_sel[KV,D]→o[S,D]` | 每头 `4·S·KV·D`（因果 prefill 用 `S̄=S/2`），×NH 头 |
| 稀疏注意力（QSA） | KV 位置写 `≤cap`（如 `K_selᵀ[256,≤2048]`）——封顶就是收益点，对照稠密写在证据栏 | `4·S·min(S̄,cap)·D×NH` |
| 打分 indexer | `q_idx[S,4×128]⊗K_gᵀ[128,S/4]→score[S,S/4]` | `2·S·(S/4)·(4·128)` |
| 线性注意力 state | 每步 `k_tᵀ[K,1]⊗v_t[1,V]→S_g[K,V] ×heads`；读出 `q_t[S,K]⊗S_g[K,V]→o_h[S,V]` | `O(1)/步`；内存 `heads·K·V·dtype/层` |
| MoE 路由 | `x₁[S,H]⊗W_rᵀ[H,E]→logits[S,E] →softmax→topk→ w[S,k]` | 路由 GEMM 计，softmax/topk 忽略 |
| MoE 专家 | 每专家 `x₂⊗W_guᵀ[H,2I]→[S,2I]⊙→h_e[S,I]⊗W_dᵀ[I,H]→m` ×(k+1) 分支 | 激活口径只数 k+1 个（A3B 来源） |
| 共享专家门 | `x₂[S,H]⊗W_sᵀ[H,1]→[S,1] · σ` | 忽略 |

## 排版规则（配 excalidraw-diagram 用）

- 盒内行结构（与页面 forward 解剖同构）：模块名行 · `计算式：…` 行 · **矩阵流行**（不写「矩阵流：」前缀，靠位置辨认）· `weight = …` / `flops = …` 两行。矩阵行写成**完整形状链**：`名[B,S,形状]⊗W_名ᵀ[乘序形状]→名[B,S,形状]→…→输出[B,S,·]`（行尾 FLOPs 写全式 `2·S·入·出`，不用 `2MNK` 缩写——会被读成运算符），让读者一眼看到输入 shape 怎么变成输出 shape（先例：`x₁[B,S,2048]⊗W_qkvzᵀ[2048,8192]→ q‖k‖v[B,S,8192]`）。链太长就拆两行或把权重 shape 挪到上一行参数行。
- **weight/flops 展示计算过程**（页面与图一致）：`weight = 入×出 = 16.78M`（因子链在前，数值在后）；`flops = 2·S·入·出×L 层 = 168.1M（≈16.8M/token）`。不写光秃秃的结果值。
- **` · ` 附加说明的去处**（2026-12 定）：页面 forward 里，矩阵流行/weight/flops 行**末尾不带** ` · 附加说明`（逐元素、查表无 GEMM、GQA 共享、框架融合…一律移进该行的注释列，注释内分隔符统一「；」，措辞归一「逐元素，无 matmul」「查表，无 GEMM」，重复标签合并）。管线图盒内没有注释列，才允许留在行尾。
- 一行放不下就换行，矩阵行最多占 2 行；放不下说明该步该拆成两个盒。
- **excalidraw 陷阱**：bound text 在导出（PNG/SVG）时**不会**按容器宽自动折行——写文案时必须先把每行预折到盒内宽（等宽字体 ASCII≈0.6em、CJK≈1.0em 估宽）；容器加高后 bound text 也不会自动重新居中，要按 `y = 容器.y + (H − 行数×fs×1.25)/2` 脚本重排。
- 证据卡（右侧深色）最多加 1 行矩阵摘要，别挤掉实测数字。
- 符号统一：`⊗`=矩阵乘、`⊙`=逐元素乘、`×N 头/专家`=并行复制、`→`=形状变换。
- 加矩阵行后盒高 +1~2 行（fs11 行距 ~14px），下游元素整体下移——改坐标用 python json 脚本批量，内容手改。

## 自检

- 盒里 GEMM 的 M/N/K 与 config 字段一一对应（hidden_size、head_dim×heads、moe_intermediate…）。
- FLOPs 与页面「预填充/decode」卡合计对得上：`prefill ≈ FLOPs 2·S·LIN + attn`，`decode ≈ 2N_act`。
- 每个 GEMM 都能在 transformers 源码找到对应 Linear（或注明融合/低秩）。
