# <img src="web/logo.png" alt="行什" width="40" align="absmiddle"> 行什 hangshi

整理所有开源模型的架构信息，配一张可交互的谱系图。🐻‍❄️

## 三个 tab

**谱系图** = 下面三张图。**模型图**（锚点 `#forward`）= 附上代表模型的架构图（Raschka 图库），并给它做一次 forward，每个算子列出计算式 + `[B,S,·]` shape / FLOPs / 参数量 + 注释，代码出处锚定 transformers / vLLM / SGLang main 分支指定 commit，数值由官方 config 推导（方法：InfoQ《如何定量分析 Llama 3》）。目前有 Llama-3.1-8B（GQA dense）、DeepSeek V3（MLA + MoE，671B-A37B）、Qwen3.6（混合线性注意力：每 4 层 = 3×Gated DeltaNet + 1×带输出门的 GQA；27B dense 与 35B-A3B MoE 两个入口）与 Qwen4-35B-A3B（QSA 稀疏注意力：4-token 组打分选 Top-512 组=2048 KV + 4 流 Hyper-Connections + PLE 素数哈希表 20.5B）与 Qwen3.8-Flash-Next-125B-A6B（Qwen4 同族 `qwen4_exp`：同一套 QSA+HC+PLE，规模升到 48 层 = 12 QSA + 36 GDN、512 专家选 10+1、PLE 表 51.2B）与 DeepSeek-V4-Pro（1.6T-A58B：61 层全带 KV 压缩器——CSA×30（4:1 重叠压缩 + Indexer 选 Top-1024 组）/ HCA×31（128:1），mHC 4 流双随机残差（Sinkhorn×20）、384 专家选 6+1（前 3 层 hash 查表 `tid2eid`）、分组低秩输出（o_groups 16 × o_lora 1024）、fp8+fp4 混合权重 145,116 个张量字节对账 diff 0）与 DeepSeek-V4.1-Flash（552B-A18B：40 层里只有 4 个 KV 源层带压缩器（ratio 2×18 / ratio 1×20）+ 8 个 Index 源层，其余层复用 `max(s≤i)` 的缓存，每 token 只 5.76 KB（V4-Pro 的 1/6.8）；Engram n-gram 记忆表只在第 1、14 层（两张 3.84 亿行表 = 196.6B 参数、gather 查表，官方标称 552B 正是「主干不含这两张表」，推导 551.88B）；mHC 4 流但**没有 hc_head**、384 选 6+1（带 `gate.bias_vl`、无 hash-MoE）、MTP×3 = DSpark 草稿塔（128 专家 top-3 + Markov 头）；fp8 块 32×32 + 专家 fp4，96,085 个张量 / 120 类字节对账 diff 0；**transformers 未支持 `deepseek_v41`**，锚点只有 vLLM/SGLang），每个条目都附自绘前向管线图（源文件 `assets/<key>-pipeline.excalidraw` 可用 excalidraw 编辑）（主管线 + 双轨分支 + 实测证据栏，每盒装计算式/矩阵流/weight/flops，架构图与管线图点击可放大）。🐻‍❄️

**框架图**（锚点 `#frames`）= 横轴真实时间 × 纵轴 GitHub stars 的 star 增长折线（32 个：vLLM / SGLang / Strata / Colibri / DeepInfer / FreeToken / TokenSpeed / NInfer / HyperQwen / TensorFold / Maya / HyperFlare / FlashStates / Kern / llama.cpp / Ollama / B-Line / Xenithium / Atomic-Chat / Dynamo / llm-d / EvolvingInfra / PolyStrata / DwarfStar / Splash / Gufo / oMLX / Magnitude / Basalt / OpenSet-LLM / Lucebox / OpenLake）。图下表格按当前 ⭐ 降序，**不再列 star 里程碑**，改为四栏元数据：硬件平台 / 来源（fork、based on、built on）/ 支持模型 / 核心设计（机制级：分层缓存、专家驻留与流读、控制面与执行面分离这些具体做法；每条引证到 README 小节、仓库 docs 文件或 README 自己链接的论文博客），外加类别 chip（推理引擎 25 · 编排调度 2 · 研究原型 3 · 本地客户端 1 · 存储底座 1）。hover 联动：鼠标停在表格某一行、图例 chip 或线尾标签上，两张图只突出那条曲线、其余压暗（OpenLake 是存储底座不是引擎，类别单列）。四栏只取各仓库 README、官方 docs 或 GitHub 描述的**明文**，逐条 grep 到行号才写（README 没写的会去读 docs 补齐），未明文一律标 `?`（数据 `web/data/frames_meta.json`，出处也在里面）。数据口径：当前值与创建时间 = GitHub API 精确；历史曲线以 web.archive.org 快照（具体日期的精确读数）为主，star-history.com SVG 曲线重建补中间点（±0.3k，页面悬停读数一律带 ≈）。这么绕是因为本环境的 GitHub stargazers 列表接口已下线（REST 404 / GraphQL 返回 0）。数据生成：`tooling/gen_frames_data.py` → `web/data/frames.json`（本地 `WAYBACK=0` 可跳过被墙的 Wayback；CI 默认开启并已接入每日刷新自动提交）。页内可**手动加框架**：输入框填 `owner/repo`（或 GitHub URL），GitHub API 验证存在 + star-history 拉曲线（前端 JS 解析，与 tooling 同一套逻辑），通过后立刻上图——手动系列用虚线画、chip 虚线边框，只存本浏览器 localStorage（刷新自动重抓）。🐻‍❄️

**架构逆向 = 四层证据链**（2026-12 起，先例见 Qwen4-35B-A3B 的 `source_evidence.md`）：① 官方 config.json → ② 参考实现 forward 源码（transformers main）→ ③ checkpoint 张量名单 + safetensors header 抽样（只 Range 读 header，不下载权重）→ ④ 跨框架实现比对（vLLM/SGLang，缺失即记「未支持」）。推导参数量与 ckpt `total_size` **字节级对账**（`tooling/derive_qwen4.py`，diff 0 才算闭环）。每条结论标注 **已证实 / 推断 / 未知**，并区分模型架构 ≠ 推理执行图 ≠ 硬件执行。管线图源：`assets/arch-reverse-pipeline.excalidraw` + 同名 PNG（excalidraw 打开可编辑）；模型图 tab 顶部有可展开的方法摘要。🐻‍❄️

## 三张图

**图一 · 时间谱** — 横轴 = 发布时间（2023–2025 按年，2026 按季度），图示面积 ∝ 总参数量，颜色 = 家族品牌色（取自官方 logo）。🐻‍❄️

![时间谱](assets/chart-time.png)

**图二 · 尺寸谱** — 横轴 = 总参数（0B→3T 等距刻度），色系 = 冷青蓝（家族色相映射入窗）。🐻‍❄️

![尺寸谱](assets/chart-size.png)

**图三 · 性能谱** — 纵轴 = llm-stats 综合 Elo（reasoning 类别，mu ± 95% CI），灰色竖线是置信区间，色系 = 暖金琥珀（家族色相映射入窗）。🐻‍❄️

![性能谱](assets/chart-score.png)

图上规则：白名单家族各占一行（按最新发布时间倒序），其余家族合并进 Other 带（名字带 `家族名/` 前缀）；高亮圈 = 每家族最新一代（发布超过 3 个月自动取消），白名单家族的高亮模型标签带黄底，名字带 "Flash" 且发布 6 个月内的标签带绿底；模型名里的参数量（XXB）与激活量（AXXB）一律加粗；没有官方品牌色的家族按家族名哈希取稳定配色；三谱分色系——时间谱保留品牌色原味，尺寸谱把家族色相按原顺序映射进冷青蓝窗，性能谱映射进暖金窗（跨图家族色相变、排序不变，泳道与标签仍负责认家族），容器背景也分色：时间谱米白、尺寸谱蓝灰、性能谱米黄（明暗双主题各一套）；hover 任意模型看参数、激活、下载量、Elo、单科分。🐻‍❄️

本地预览：`cd web && python3 -m http.server 8021`，打开 http://127.0.0.1:8021/ ，模型图在 http://127.0.0.1:8021/#forward 🐻‍❄️

## 模型图 sample · Qwen4-35B-A3B 前向管线

「模型图」tab 的 sample（自绘，非 Raschka 图库）：左 = 前向主管线，每 4 层 = 3×GDN + 1×QSA 双轨、Hyper-Connections 4 流残差、PLE 旁路（仅第 2 层）、MoE 8+1 路由——**每个模块盒装齐：计算式 · 矩阵流（每矩阵有名有 shape：`x⊗W_kᵀ[2048,512]→k[B,S,512]` · FLOPs = 2·M·N·K）· 权重 shape/参数**（与页面 forward 解剖同一套数字）；右 = 实测证据栏 + 每 token 速览，各组件参数/激活/内存 + ckpt 字节级对账 diff 0。缩略图点击看原图（4457×8608），源文件 `assets/qwen4-35b-a3b-pipeline.excalidraw` 可用 excalidraw 打开编辑。🐻‍❄️

<a href="assets/qwen4-35b-a3b-pipeline.png"><img src="assets/qwen4-35b-a3b-pipeline.png" alt="Qwen4-35B-A3B 前向管线图" width="460"></a>

## 数据

- 186 个模型 / 53 个家族，全部带参数量（Dense 标总量，MoE 标 `-A激活`，估算值带 `~`）🐻‍❄️
- 架构图：[Sebastian Raschka — LLM Architecture Gallery](https://sebastianraschka.com/llm-architecture-gallery/) 🐻‍❄️
- config.json：官方仓库经 hf-mirror / ModelScope 抓取（国内直连）🐻‍❄️
- 性能分数：[llm-stats](https://llm-stats.com) 免费 API（综合 Elo + GPQA/MMLU-Pro/SWE-bench/HLE）🐻‍❄️
- 框架四栏（硬件 / 来源 / 支持模型 / 核心设计）：只信各仓 README 与官方 docs 明文，逐条 grep 到行号，出处记在每条目 `evidence`（核心设计另有 `core_design` 引证）；当前 ⭐ 仍由 `tooling/gen_frames_data.py` 每日刷新，元数据手工维护在 `web/data/frames_meta.json`（两文件按 repo 小写名 join，CI 不会冲掉）🐻‍❄️

## 更新

**随 repo 的 skill**：`.claude/skills/model-page/` —— 「模型图」tab 一个模型页的端到端生成流程（入库 → 四层证据链 + 字节对账 → 架构图 → 自绘管线图 → 卡片接线 → 验收），先例 Qwen4-35B-A3B；`.claude/skills/excalidraw-diagram/` —— 本仓库所有 excalidraw 图（三谱除外，如 Qwen4 前向管线图）都由它生成；渲染栈已适配国内网络（localhost http 渲染；渲染依赖缓存 `esm_local/` 属生成物不入库，由 `mirror_esm.py` 现场拉 jsdelivr 生成），新环境 `uv sync && uv run playwright install chromium && uv run python mirror_esm.py` 即可离线出图。🐻‍❄️

GitHub Actions 每日自动（cron 03:30 UTC = 北京 ~11:30，GitHub 的 schedule 实际常延迟几小时）：重抓图库、比对上游 config（sha256 变了才重下）、刷日期与热度、重新生成数据、刷新 llm-stats 性能分，自动提交；org 巡检出的新模型候选只列在该次 run 摘要里供人工过目，不自动入库。`tooling/gen_web_data.py` 顺手写 `web/data/meta.json`（生成时间戳，北京时间），**谱系图 tab 顶部**据此显示「谱系图数据刷新 …｜perf.json 上次变化 …」——perf.json 只有分数真的变了才会产生 commit，所以它的时间是「上次变化」不是「上次抓取」；没有 meta.json 时页面退回 HTTP `Last-Modified`。超过 30 小时没刷新会在页上标一句「当日 CI 未落地」。注意 `assets/chart-*.png` 只是 README 的静态快照（会滞后），页面上的三张谱每次打开都现读 `web/data/models.json`。本地工具：`tooling/discover_new.py`（org 巡检）、`tooling/fetch_perf.py`（性能分）、`tooling/check_sizes.py`（参数审计）。🐻‍❄️

```
categories/<category>/models/<family>/<model>/   # config.json + architecture.webp + source.md
categories/<category>/data/manifest.json          # 模型索引
web/index.html                                    # 三图一站（纯静态）
tooling/                                          # 抓取/巡检/生成脚本
```

原则：数字只信官方 config / 模型卡，估算值一律标 `~`，拿不准标 `?`，不编造。🐻‍❄️
