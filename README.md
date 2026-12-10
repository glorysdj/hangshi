# <img src="web/logo.png" alt="行什" width="40" align="absmiddle"> 行什 hangshi

整理所有开源模型的架构信息，配三张可交互的图。在线：<https://glorysdj.github.io/hangshi/> 🐻‍❄️

## 三个 tab

| tab | 锚点 | 是什么 |
|---|---|---|
| 谱系图 | `/` | 191 个模型 / 53 个家族，三张图：时间谱 / 尺寸谱 / 性能谱 |
| 模型图 | `#forward` | 代表模型的一次 forward 解剖：每个算子列计算式 + `[B,S,·]` shape + FLOPs + 参数量，代码锚定 transformers / vLLM / SGLang 指定 commit，附架构图与自绘前向管线图 |
| 框架图 | `#frames` | 32 个开源推理框架的 GitHub stars × 时间折线 + 四栏元数据表 |

本地预览：`cd web && python3 -m http.server 8021` → <http://127.0.0.1:8021/> 🐻‍❄️

## 谱系图（三张图）

**时间谱** — 横轴 = 发布时间（2023–2025 按年、2026 按季度），面积 ∝ 总参数量，颜色 = 家族品牌色（取自官方 logo）。🐻‍❄️

![时间谱](assets/chart-time.png)

**尺寸谱** — 横轴 = 总参数（0B→3T），色系 = 家族色相映射进冷青蓝窗。🐻‍❄️

![尺寸谱](assets/chart-size.png)

**性能谱** — 纵轴 = llm-stats 综合 Elo（reasoning，mu ± 95% CI 灰竖线），色系 = 家族色相映射进暖金窗。🐻‍❄️

![性能谱](assets/chart-score.png)

图上规则：白名单家族各占一行（最新发布时间倒序），其余并入 Other 带（名字带 `家族名/` 前缀）；高亮圈 = 每家族最新一代（发布超 3 个月自动取消）；黄底 chip = 白名单家族高亮模型，绿底 chip = 名字带 "Flash" 且 6 个月内发布；参数/激活量一律加粗；无品牌色的家族按家族名哈希配色；config 缺失的模型用虚线圈标记（不淡化家族色）；hover 看参数、激活、热度、Elo、架构图。快照 `assets/chart-*.png` 会滞后，页面每次打开现读 `web/data/models.json`。🐻‍❄️

## 模型图（目前有这些）

| 模型 | 架构要点 |
|---|---|
| Llama-3.1-8B | GQA dense，入门样例 |
| DeepSeek V3 | MLA + MoE（671B-A37B） |
| Qwen3.6（27B / 35B-A3B） | 混合线性注意力：每 4 层 = 3×Gated DeltaNet + 1×带输出门的 GQA |
| Qwen3.8-Flash-Next-125B-A6B | Qwen4 同族 `qwen4_exp`：QSA+HC+PLE，48 层 = 12 QSA + 36 GDN、512 专家选 10+1、PLE 表 51.2B |
| Qwen4-35B-A3B | QSA 稀疏注意力（4-token 组打分选 Top-512 组 = 2048 KV）+ 4 流 Hyper-Connections + PLE 素数哈希表 20.5B |
| DeepSeek-V4-Pro（1.6T-A58B） | 61 层全带 KV 压缩器：CSA×30（4:1 重叠压缩 + Indexer 选 Top-1024 组）/ HCA×31（128:1）；mHC 4 流双随机残差（Sinkhorn×20）；384 选 6+1，前 3 层 hash 查表 `tid2eid`；分组低秩输出（o_groups 16）；145,116 张量字节对账 diff 0 |
| DeepSeek-V4.1-Flash（552B-A18B） | 40 层只有 4 个 KV 源层带压缩器（ratio 2×18 / 1×20）+ 8 个 Index 源层，其余复用 `max(s≤i)` 缓存 → 每 token 仅 5.76 KB（V4-Pro 的 1/6.8）；Engram n-gram 记忆表仅第 1、14 层（两张 3.84 亿行 = 196.6B，官方 552B = 主干不含这两张表，推导 551.88B）；mHC 无 `hc_head`；MTP×3 = DSpark 草稿塔；transformers 未支持，锚点只有 vLLM/SGLang；96,085 张量字节对账 diff 0 |

每个条目附自绘前向管线图（主管线 + 双轨分支 + 实测证据栏，每盒装计算式 / 矩阵流 / weight / flops；架构图与管线图点击放大），源文件 `assets/<key>-pipeline.excalidraw` 可用 excalidraw 编辑。🐻‍❄️

sample · Qwen4-35B-A3B（4457×8608，点击查看原图）：🐻‍❄️

<a href="assets/qwen4-35b-a3b-pipeline.png"><img src="assets/qwen4-35b-a3b-pipeline.png" alt="Qwen4-35B-A3B 前向管线图" width="460"></a>

## 框架图

横轴真实时间（坐标与谱系图共用）× 纵轴 GitHub stars，拆两张（≥10k 每 20k 一档 / <10k 每 1k 一档）；图下表格按当前 ⭐ 降序，四栏元数据 = 硬件平台 / 来源（fork、based on）/ 支持模型 / 核心设计（机制级），类别 chip：推理引擎 25 · 编排调度 2 · 研究原型 3 · 本地客户端 1 · 存储底座 1；hover 表格行 / 图例 / 线尾标签联动高亮。🐻‍❄️

数据口径：当前值与创建时间 = GitHub API 精确；历史以 web.archive.org 快照精确读数为主、star-history.com SVG 曲线重建补中间点（±0.3k，页面读数一律带 ≈）——这么绕是因为本环境 GitHub stargazers 列表接口已下线（REST 404 / GraphQL 0）。四栏只信各仓 README / 官方 docs **明文**，逐条 grep 到行号，出处记在 `web/data/frames_meta.json` 的 `evidence`，未明文一律标 `?`。页内可手动加框架（`owner/repo`，API 验证 + star-history 现拉曲线，虚线系列，只存本浏览器）。🐻‍❄️

## 方法 · 架构逆向四层证据链

① 官方 config.json → ② 参考实现 forward 源码（transformers main）→ ③ ckpt 张量名单 + safetensors header 抽样（只 Range 读 header，**不下载权重**）→ ④ 跨框架比对（vLLM / SGLang，缺失即记「未支持」）。推导参数量与 ckpt `total_size` 字节级对账（`tooling/derive_<key>.py`，**diff 0 才算闭环**）。结论标注已证实 / 推断 / 未知；模型架构 ≠ 推理执行图 ≠ 硬件执行。先例：Qwen4 的 `source_evidence.md`；方法图 `assets/arch-reverse-pipeline.excalidraw`。🐻‍❄️

## 数据与口径

- 架构图：[Sebastian Raschka — LLM Architecture Gallery](https://sebastianraschka.com/llm-architecture-gallery/) 🐻‍❄️
- config.json：官方仓库经 hf-mirror / ModelScope 抓取（国内直连）🐻‍❄️
- 性能分数：[llm-stats](https://llm-stats.com) 免费 API（综合 Elo + GPQA / MMLU-Pro / SWE-bench / HLE）🐻‍❄️
- 框架 stars：`tooling/gen_frames_data.py` → `web/data/frames.json`（本地 `WAYBACK=0` 跳过被墙的 Wayback）🐻‍❄️
- 原则：数字只信官方 config / 模型卡，估算值标 `~`，拿不准标 `?`，不编造。🐻‍❄️

## 每日更新与新鲜度

GitHub Actions（cron 03:30 UTC = 北京 ~11:30，GitHub schedule 常延迟几小时）：重抓图库、比对上游 config（sha256 变了才重下）、刷日期与热度、重生成数据、刷性能分、刷框架 stars，自动提交；org 巡检（`tooling/discover_new.py`）的新模型候选只进该次 run 摘要，**人工过目才入库**。本地工具：`tooling/fetch_perf.py`（性能分）、`tooling/check_sizes.py`（参数审计）。🐻‍❄️

三个 tab 顶部各一行「最后更新（北京）+ 更新者（GitHub Action / Ice Bear）」，超 30 小时没刷会标醒目提示；时间戳来自 `web/data/meta.json` 与 `frames.json` 的 `generated/by` 字段。🐻‍❄️

## 随 repo 的 skill

| skill | 干什么 |
|---|---|
| `.claude/skills/model-page/` | 模型图 tab 一个模型页的端到端生成（入库 → 证据链 + 字节对账 → 出图 → 接线 → 验收） |
| `.claude/skills/lineage-chart/` | 谱系图的创建与更新（manifest 入库、尺寸口径、色系与高亮规则、验收） |
| `.claude/skills/frames-chart/` | 框架图的创建与更新（双源 stars 数据、加框架三处同步、验收） |
| `.claude/skills/excalidraw-diagram/` | 本 repo 所有 excalidraw 图的渲染栈（已适配国内网络：`uv sync && uv run playwright install chromium && uv run python mirror_esm.py` 离线出图） |
| `.claude/skills/matrix-calc/` | 管线图/模型页里矩阵计算的标准画法（形状链 + FLOPs 全式） |

## 目录

```
categories/<category>/models/<family>/<model>/   # config.json + architecture.webp + source.md
categories/<category>/data/manifest.json          # 模型索引（唯一数据入口）
web/index.html                                    # 三个 tab 一站（纯静态）
web/data/                                         # models / perf / frames / meta 等生成数据
assets/                                           # README 快照图 + excalidraw 图源
tooling/                                          # 抓取 / 巡检 / 推导 / 生成脚本
```
