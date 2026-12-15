# <img src="web/logo.png" alt="行什" width="40" align="absmiddle"> 行什 hangshi

整理所有开源模型的架构信息，配可交互的图。在线：<https://glorysdj.github.io/hangshi/> 🐻‍❄️

## 四个 tab

| tab | 锚点 | 是什么 |
|---|---|---|
| 谱系图 | `/` | 194 个模型 / 53 个家族，四张图：时间谱 / 尺寸谱 / 性能谱 / AA 性能谱 |
| 模型图 | `#forward` | 代表模型的一次 forward 解剖：每个算子列计算式 + `[B,S,·]` shape + FLOPs + 参数量，代码锚定 transformers / vLLM / SGLang 指定 commit，附架构图与自绘前向管线图 |
| 框架图 | `#frames` | 294 个开源推理框架的 GitHub stars × 时间折线（三张图）+ 四栏元数据表 |
| 框架分析 | `#analysis` | 对指定框架逐个分析五块：roadmap / RFC 讨论 / release 时间（含间隔）/ release feature / 热门技术讨论；框架由 glorysdj 指定逐个添加 |

本地预览：`cd web && python3 -m http.server 8021` → <http://127.0.0.1:8021/> 🐻‍❄️

## 谱系图（四张图）

- **时间谱**：横轴 = 发布时间（2023–25 按年、2026 按季度），面积 ∝ 总参数量 🐻‍❄️
- **尺寸谱**：横轴 = 总参数（0B→3T） 🐻‍❄️
- **性能谱**：纵轴 = llm-stats 推理 Elo（mu ± 95% CI 灰竖线） 🐻‍❄️
- **AA 性能谱**：纵轴 = Artificial Analysis 智能指数（细灰线 = 最低 effort） 🐻‍❄️

图上规则：模型色 = 家族品牌色、四图统一（各图靠背景色区分）；白名单家族各占一行，其余并入 Other 带（名字带 `家族名/` 前缀）；高亮圈 = 每家族最新一代（发布超 3 个月自动取消）；黄 chip = 白名单家族高亮模型，绿 chip = 名字带 "Flash" 且 6 个月内发布；全员标注（高亮粗体 + 小字，贪心避让零重叠）；config 缺失的模型用虚线圈标记；hover 看参数、激活、热度、Elo、架构图。图宽随容器自适应（保底总宽 1720，更窄横向滚动）。快照 `assets/chart-*.png` 会滞后，页面每次打开现读 `web/data/models.json`。🐻‍❄️

![时间谱](assets/chart-time.png)

![尺寸谱](assets/chart-size.png)

![性能谱](assets/chart-score.png)

## 模型图（目前 8 个）

| 模型 | 架构要点 |
|---|---|
| Llama-3.1-8B | GQA dense，入门样例 |
| DeepSeek V3 | MLA + MoE（671B-A37B） |
| Qwen3.6（27B / 35B-A3B） | 混合线性注意力：每 4 层 = 3×Gated DeltaNet + 1×带输出门的 GQA |
| Qwen3.8-Flash-Next-125B-A6B | QSA + Hyper-Connections + PLE：48 层 = 12 QSA + 36 GDN，512 专家选 10+1 |
| Qwen4-35B-A3B | QSA 稀疏注意力（打分选 Top-512 组）+ 4 流 Hyper-Connections + PLE 哈希表 20.5B |
| DeepSeek-V4-Pro（1.6T-A58B） | 全层 KV 压缩：CSA×30（4:1 + Indexer 选 Top-1024 组）/ HCA×31（128:1）；mHC 4 流双随机残差；145k 张量字节对账 diff 0 |
| DeepSeek-V4.1-Flash（552B-A18B） | 仅 4 个 KV 源层带压缩器 → 每 token 5.76 KB（V4-Pro 的 1/6.8）；Engram 记忆表 196.6B 不计入官方 552B；96k 张量字节对账 diff 0 |

每个条目附自绘前向管线图（主管线 + 双轨分支 + 实测证据栏，点击放大），源文件 `assets/<key>-pipeline.excalidraw` 可用 excalidraw 编辑。🐻‍❄️

sample · Qwen4-35B-A3B（4457×8608，点击查看原图）：🐻‍❄️

<a href="assets/qwen4-35b-a3b-pipeline.png"><img src="assets/qwen4-35b-a3b-pipeline.png" alt="Qwen4-35B-A3B 前向管线图" width="460"></a>

## 框架图

横轴真实时间（坐标与谱系图共用）× 纵轴 GitHub stars，拆三张（≥10k 每 20k 一档 / 2k–10k 每 1k 一档 / <2k 每 500 一档；其中 <1k ⭐ 小仓只画与 Intel/Arc 相关或近 30 天涨星 ≥100 的，其余见表格）；纵轴刻度在左右两侧（图比屏宽、横向滚动时右缘也有刻度），宽度与谱系图四张恒一致；图下表格按当前 ⭐ 降序，四栏元数据 = 硬件平台 / 来源 / 支持模型 / 核心设计；hover 表格行 / 图例 / 线尾标签联动高亮；图高随可见系列数自动拉高（每条约 17px 线尾标签），全景 294 仓下标签零重叠。🐻‍❄️

数据口径：当前值与创建时间 = GitHub API 精确；历史 = web.archive.org 快照读数 + star-history.com SVG 曲线重建（±0.3k，页面读数带 ≈）。四栏只信各仓 README / 官方 docs 明文，出处记在 `web/data/frames_meta.json` 的 `evidence`，未明文一律标 `?`。页内可手动加框架（虚线系列，只存本浏览器）。🐻‍❄️

## 方法 · 架构逆向四层证据链

① 官方 config.json → ② 参考实现源码（transformers / vLLM / SGLang）→ ③ ckpt 张量名单 + safetensors header 抽样（只 Range 读 header，**不下载权重**）→ ④ 跨框架比对。推导参数量与 ckpt `total_size` 字节级对账（`tooling/derive_<key>.py`，**diff 0 才算闭环**）。结论标注已证实 / 推断 / 未知。🐻‍❄️

## 数据与口径

- 架构图：[Sebastian Raschka — LLM Architecture Gallery](https://sebastianraschka.com/llm-architecture-gallery/) 🐻‍❄️
- config.json：官方仓库经 hf-mirror / ModelScope 抓取（国内直连） 🐻‍❄️
- 性能分数：[llm-stats](https://llm-stats.com) 免费 API 🐻‍❄️
- AA 智能指数：`tooling/fetch_aa.py` → `web/data/aa.json`（抓 artificialanalysis.ai 页面数据，只收 AA 评测过的模型） 🐻‍❄️
- 框架 stars：`tooling/gen_frames_data.py` → `web/data/frames.json`（本地 `WAYBACK=0` 跳过被墙的 Wayback） 🐻‍❄️
- 框架分析：`tooling/gen_frame_analysis.py` → `web/data/frame_analysis.json`（release / RFC / 热门讨论 auto 抓 GitHub API；roadmap 与 feature 分析人工整理，只认明文） 🐻‍❄️
- 原则：数字只信官方 config / 模型卡，估算值标 `~`，拿不准标 `?`，不编造。 🐻‍❄️

## 每日更新与新鲜度

GitHub Actions（cron 03:30 UTC = 北京 ~11:30，常延迟几小时）：重抓图库、比对上游 config、刷日期与热度、重生成数据、刷性能分、刷框架 stars，自动提交；org 巡检（`tooling/discover_new.py`）的新模型候选只进 run 摘要，**人工过目才入库**。四个 tab 顶部各一行「最后更新（北京）+ 更新者」，超 30 小时没刷标醒目提示。🐻‍❄️

## 随 repo 的 skill

| skill | 干什么 |
|---|---|
| `.claude/skills/model-page/` | 模型图一个模型页的端到端生成（入库 → 证据链 + 字节对账 → 出图 → 接线 → 验收） |
| `.claude/skills/lineage-chart/` | 谱系图四张图的创建与更新（manifest 入库、尺寸口径、配色与标注规则、动态宽度、验收） |
| `.claude/skills/frames-chart/` | 框架图的创建与更新（双源 stars 数据、加框架三处同步、验收） |
| `.claude/skills/frame-analysis/` | 框架分析 tab 的创建与更新（auto 三块抓取、人工 roadmap/feature 口径、加框架流程） |
| `.claude/skills/excalidraw-diagram/` | 本 repo 所有 excalidraw 图的渲染栈（已适配国内网络：`uv sync && uv run playwright install chromium && uv run python mirror_esm.py` 离线出图） |
| `.claude/skills/matrix-calc/` | 管线图/模型页里矩阵计算的标准画法（形状链 + FLOPs 全式） |

## 目录

```
categories/<category>/models/<family>/<model>/   # config.json + architecture.webp + source.md
categories/<category>/data/manifest.json          # 模型索引（唯一数据入口）
web/index.html                                    # 三个 tab 一站（纯静态）
web/data/                                         # models / perf / aa / frames / meta 等生成数据
assets/                                           # README 快照图 + excalidraw 图源
tooling/                                          # 抓取 / 巡检 / 推导 / 生成脚本
```
