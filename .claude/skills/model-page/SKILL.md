---
name: model-page
description: 端到端生成行什「模型图」tab 的一个模型页——数据入库 + 四层证据链 + forward 解剖 + 架构图 + 自绘前向管线图 + config/参数/预填充/decode/KV 卡片。Use when 新增或更新一个模型的模型图页（"把 XX 加进模型图" / "给 XX 生成模型页" / "解剖 XX"）。
---

# 行什 · 模型页生成（model-page）

一个「模型页」= `web/index.html` Tab 2（`#forward`）里的一个模型条目，侧栏卡片依次为：
**架构图卡 → 前向管线图卡 → config.json chips 卡 → 参数量拆解卡 → 预填充卡 → decode 卡 → KV cache 卡**，
主区是一次可交互 forward 解剖（每个算子：计算式 + `[B,S,·]` shape + FLOPs + 参数量 + transformers/vLLM/SGLang 三框架行号锚点，hover 看锚点出处）。

先例（照抄结构）：`categories/text-gen/models/qwen/qwen4-35b-a3b/`（source_evidence.md + config.json + architecture.webp）、`tooling/derive_qwen4.py`、`assets/qwen4-35b-a3b-pipeline.excalidraw/.png`、index.html 里 `qwen4` 工厂函数。

## 交付清单（逐项打勾，全齐才算完）

1. `categories/text-gen/models/<family>/<key>/`：`config.json` + `architecture.webp` + `source_evidence.md`
2. `categories/text-gen/data/manifest.json` 条目 + `python3 -I tooling/gen_web_data.py` 重生成 `web/data/models.json`
3. `tooling/derive_<key>.py`：字节级对账 **diff 0**（不达标不进页面）
4. 架构图 `web/arch/<key>.webp`（Raschka 图库优先，缺图走 Step 3 兜底）
5. 管线图 `assets/<key>-pipeline.excalidraw` + 同名 PNG → 拷 `web/arch/<key>-pipeline.png`（用同 repo 的 `excalidraw-diagram` skill 生成）
6. `web/index.html`：模型工厂函数 + `MODELS` 注册（`const MODELS={...}`）+ **`MDATE` 与 `MSHORT` 两张表同步补该 key**（`let cur=MODELS...` 之后；tab 按 `MDATE` 发布时间倒序排、按钮显示短名+日期角标，`MDATE` 值必须与 manifest/models.json 的 date 一致）+ 顶部锚点注释块补该模型的 T/V/S commit
7. README「两个 tab」段的"目前有 …"列表更新
8. 本地预览验收（Step 6）后 commit + push

## Step 0 · 前置（中国大陆网络）

- config / index.json 一律先走 hf-mirror（`https://hf-mirror.com/<org>/<repo>/resolve/main/config.json`），挂了换 ModelScope。
- 抓取前先 `curl -o /dev/null -w "%{http_code}" --max-time 8 <url>` 探连通性。
- 权重**永远不下载**——③ 层证据只 Range 读 header（见 Step 2）。

## Step 1 · 数据入库（pipeline）

- 目录约定：`categories/<category>/models/<family>/<key>/{config.json, architecture.webp}`，key 小写连字符（如 `qwen4-35b-a3b`）。
- 常规模型走 `python3 -I tooling/scrape_gallery.py`（Raschka 图库 → webp + config 自动入库写 manifest；重跑便宜，非空即跳过）。手动补模型时照抄 manifest 现有条目字段：`key/label/family/path/figure/config/date/dateSource`。
- 改完 manifest 跑 `python3 -I tooling/gen_web_data.py`（→ `web/data/models.json`，供谱系图三张图用）。**注意：模型图 tab 的条目是手写 JS，不读 models.json，两边都要动。**
- config 时效：`tooling/update_configs.py`（sha256 变了才重下）；参数可疑跑 `tooling/check_sizes.py` 审计。
- 记下 config 的 sha256 前缀，写进 source_evidence.md ① 层。

## Step 2 · 四层证据链（模型页的灵魂，先例 source_evidence.md）

① **官方 config.json**（本目录）
② **参考实现 forward 源码**：transformers main 分支，记 `repo @sha (日期) 文件路径`；通读该模型的 modeling_*.py，把每个组件的张量形状记全
③ **ckpt 张量名单 + safetensors header 抽样**（不下载权重）：
```
curl -s "https://hf-mirror.com/<org>/<repo>/resolve/main/model.safetensors.index.json" -o /tmp/index.json
# header 抽样：文件前 8 字节 = little-endian u64 header 长度 N，N 一般 <1MB
curl -s -r 0-1048575 "https://hf-mirror.com/.../model-00001-of-000NN.safetensors" | head -c 1048576 | python3 -c "import sys,json;b=sys.stdin.buffer.read();n=int.from_bytes(b[:8],'little');print(json.loads(b[8:8+n]))" # 抽查 2-3 个 shard
```
④ **跨框架比对**：vLLM / SGLang main 分支检索该模型实现；**缺失就明记「未支持」+ 检索日期**。注意各家命名可能不同（先例：transformers 叫 `qwen4_moe`，SGLang/vLLM 叫 `qwen4_exp`——2026-12-06 曾因只搜一个名字误判 vLLM 未支持）：下「未支持」结论前至少换 2 种命名 + 查 model registry（vLLM 是 `vllm/model_executor/models/registry.py`）再定。

然后写 `tooling/derive_<key>.py`：由 ①② 推导**全部**张量字节数，对比 ③ 的 `index.json metadata.total_size`，`assert pred==EXPECTED`（可带 index.json 路径参数）。要点：

- 每个组件一个字节表达式（照抄 derive_qwen4.py 的 `ATT/GDN/FF/HCG/PLE/VIS/MTP` 写法），非标组件（如素数词表、pad 到 divisible_by）要在脚本里复现并 assert 中间值。
- 顺带推导并打印：`coreB/totalB/actB`（激活按 top-k 路由只数被选专家）、`kv_tok`（每 token KV 字节）、线性注意力的常数状态。
- **diff 0 才算闭环**；对不上就回 ②③ 找漏项，不许调系数硬凑。

`source_evidence.md` 结构（严格照 Qwen4 那份）：方法四层 → 代码锚点 T/V/S 三行 → **已证实**（多源交叉 ∧）/ **推断**（单一来源或命名约定）/ **未知·未支持** → 概念区分（模型架构 ≠ 推理执行图 ≠ 硬件执行）。每个数字标注来源层。

## Step 3 · 架构图

- 优先 Raschka 图库：`scrape_gallery.py` 已抓到 `categories/.../architecture.webp`；页面用 `web/arch/<key>.webp`（gallery 每日 CI 自动刷新，manifest `figure` 字段是原链）。
- 图库没收录：卡片 note 写「Raschka 图库暂未收录」，指向官方技术报告图（arxiv 链接），或用 excalidraw 自绘一张放 `web/arch/`。

## Step 4 · 前向管线图（自绘，用 excalidraw-diagram skill）

- 先加载同 repo 的 `.claude/skills/excalidraw-diagram/SKILL.md`，按它的流程（研究 → 分节生成 JSON → 渲染验证）。
- 版式范式（照 Qwen4 那张）：左侧 = 前向主管线纵向流（输入 → embedding → 容器虚线框「×N 层」→ 输出头 → logits）；分支结构画双轨（如 QSA∥GDN）；旁路组件用虚线卡；右侧 = **实测证据栏**（深色圆角卡，每组件一张：参数/激活/内存 + 字节对账 diff 0 一张 + 每 token 速览一张）；图例在证据栏底部；底部 = 锚点小字（T/V/S commit + 未支持声明）。
- **每个模块盒四行（与页面 forward 解剖同一套数字）**：模块名行 · `计算式：…` 行 · **矩阵流行**（画法见同 repo 的 `.claude/skills/matrix-calc/`：完整形状链 `名[形状]⊗Wᵀ[乘序]→名[形状]` · 无 GEMM/逐元素在行尾标注 · 不加「矩阵流：」前缀）· `weight = …` 行（权重 shape + 参数量）· `flops = …` 行（FLOPs 全式，取代单独的 shape 行）。数据直接取自 index.html 该模型的 `rows()`（calc/shp/par）与 derive 输出，不要两套数。
- 排版防溢出经验：主线盒宽 ≥460、双轨道宽 ≥320；盒内细节行用 fs11（fs12 只给短行）；一行预算 ≈ 卡片内宽÷字号，CJK≈1 单位、ASCII≈0.6 单位，CJK 行 ≤28 单位、证据卡行 ≤40 单位，超了手动换行；自由文本声明的 width 必须 ≥ 实际宽度（导出画布按声明值裁，不够会截尾）；证据栏 7 张卡从顶到底均匀铺满与主线下端对齐，避免右下空洞；支线标签放箭头落点外侧，别被箭头穿字。
- 渲染-目检循环 ≥3 轮：整图看构图 → 裁证据栏/主线带全分辨率查贴边 → 修 → 再渲；改文案/坐标等机械批量可用 python json 脚本，设计内容手改。
- 颜色沿用页面 `KIND` 语义：蓝 = 投影/主干，绿 = 线性注意力/查表，紫 = 打分/选组决策，粉 = MoE，橙 = embedding/logits/决策菱形，紫虚线 = ×N 容器。
- 渲染（国内离线栈，见 excalidraw-diagram skill）：`uv sync && uv run playwright install chromium && uv run python mirror_esm.py`，再 `render_excalidraw.py` 出 2x PNG。产物：`assets/<key>-pipeline.excalidraw`（入库可编辑）+ `.png`（入库）→ 拷一份 `web/arch/<key>-pipeline.png`。

## Step 5 · 接线 web/index.html（Tab 2）

Tab 2 是一个 IIFE；每个模型一个工厂函数（照抄 `llamaModel()` / `qwen4` 那个），返回对象注册进 `const MODELS={key:fn(),...}`。字段 schema：

| 字段 | 作用 | 约束 |
|---|---|---|
| `name,C` | 显示名；config 常量表 | `C` 逐字段抄 config.json（H/L/NH/NKV/HD/I/V/CTX…） |
| `LIN,TOT,wBytes` | 线性参数量 / 总参数 / 权重字节 | 必须与 derive 脚本的 `actB/coreB/totalB` 一致 |
| `wLabel,kvTokTot,kvRow,kvRead` | decode 卡文案与 KV 字节 | 线性注意力等非常规 KV 用 `kvRead/kvRow` 覆写 |
| `attFlops(B,Q,sq),attLabel` | 注意力 FLOPs 估算 | 因果平均注释写进 label |
| `arch:{img,note,pipe:{img,note}}` | 架构图卡 + 管线图卡 | img 相对 `web/`；note 带图源外链 + 证据链外链 |
| `REF:{T,V,S}` | 三框架锚点 | `{f:'repo:file', sha:'短sha 日期'}`，hover tooltip 出处 |
| `chips:[…]` | config.json 直译卡 | 每条一个 config 事实（H=…、heads=…、bf16、θ=…），**不许写推导值** |
| `flownote` | 解剖脚注 | 近似口径说明（哪些项不计 FLOPs 等） |
| `bands:[{cls,n,h}]` | 「×L 层」内分组带 | `n` = 该带包含 `rows()` 里 `g:'L'` 行的连续段长度，顺序必须一致 |
| `head(st),rows(st),paramTable(),kvTable(st)` | 层头文案 / 解剖行 / 两张卡表 | 行 = `R(g,kind,nm,calc,shp,fl,rf,note,par)`；`g:'pre'|'L'|'post'`；`kind` 取 `KIND` 九种；`rf={T:'行号 符号',V:…,S:…}` **行号按 REF 的 sha 核对** |

同时把该模型的 T/V/S 锚点补进 Tab 2 顶部注释块（"代码锚点（抓取自各仓库 main 分支…）"一段）。

## Step 6 · 验收（全部过了才 commit）

- `python3 -I tooling/derive_<key>.py /tmp/index.json` → `OK · 字节级对账 diff=0`。
- `cd web && python3 -m http.server 8021` → `http://127.0.0.1:8021/#forward`：新 tab 可切换；预填充/decode 切换、B/S 改值不报错；hover 锚点 b 标签 tooltip 显示正确 repo+sha；四张卡数字与 derive 输出**三处一致**（chips vs 参数拆解 vs 管线图证据栏）。
- README：「两个 tab」段"目前有 …"补上该模型 + 一行特征；若加了 sample 级管线图，考虑 README 嵌图（`<a href>` + `<img width="460">`）。
- commit：中文信息（照 repo 历史风格），**不加任何 Claude 署名**；push 失败别反复重试，本地攒 commit，网络稳定再一次性推。
