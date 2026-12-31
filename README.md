# <img src="web/logo.png" alt="行什" width="40" align="absmiddle"> 行什 hangshi

整理所有开源模型的架构信息，配可交互的图。在线：<https://glorysdj.github.io/hangshi/> 🐻‍❄️

## 五个 tab

| tab | 锚点 | 是什么 |
|---|---|---|
| 谱系图 | `/` | 两个类别可切换：文本生成 194 / 53 家族、Omni 生成 116 / 49 家族（图像 27 · 视频 29 · 3D 5 · 编辑 11 · 语音识别 14 · 语音合成 18 · 视频超分 3 · 全模态 9，按模态分目录存、合并画一张）；四张图：时间谱 / 尺寸谱 / 性能谱 / AA 性能谱（后两张只在文本生成显示） |
| 模型图 | `#forward` | 代表模型的一次 forward 解剖：每个算子列计算式 + `[B,S,·]` shape + FLOPs + 参数量，代码锚定 transformers / vLLM / SGLang 指定 commit，附架构图与自绘前向管线图 |
| 推理框架图 | `#frames` | 294 个开源推理框架的 GitHub stars × 时间折线（三张图）+ 四栏元数据表 |
| Agent 框架图 | `#agents` | 105 个开源 agent 框架的 GitHub stars × 时间折线（三张图）+ 八类形状图例 + 四栏元数据表 |
| 框架分析 | `#analysis` | 对指定框架逐个分析五块：roadmap / RFC 讨论 / release 时间（含间隔）/ release feature / 热门技术讨论；框架由 glorysdj 指定逐个添加 |

本地预览：`cd web && python3 -m http.server 8021` → <http://127.0.0.1:8021/> 🐻‍❄️

## 谱系图（四张图）

类别切换（图上方按钮，glorysdj 2026-12-16："除了text-gen以外的都是omni-gen，放在一起"）：**文本生成**（194 / 53）与 **Omni 生成**（116 / 49——图像生成 27：SDXL·SD3·FLUX（含 FLUX.3-klein）·Qwen-Image（含 2.1）·Z-Image·HunyuanDiT·Chroma·ERNIE-Image·Lumina-Image-2.0·HunyuanImage·MiniMax-H3-Image… / 视频生成 29：SVD·CogVideoX·Wan（含 I2V·VACE·S2V·Animate）·AnimateDiff·HunyuanVideo·Cosmos·LTX（含 2.5）·FramePack·MiniMax-H3（同步音视频，33B 单流）… / 3D 生成 5：TRELLIS·TRELLIS.2 / Hunyuan3D-2·2mini / SF3D / 图像编辑 11：Qwen-Image-Edit / BAGEL / FLUX Kontext·Fill / Step1X-Edit / OmniGen2 / HiDream-E1 / JoyAI-Image-Edit / FireRed-Image-Edit / Instruct-Pix2Pix / 语音识别 14：Whisper large-v3·large-v3-turbo·Qwen3-ASR 1.7B·Small·Parakeet-TDT·Canary-1b-v2·Nemotron-ASR-Streaming·Voxtral-Mini·Cohere Transcribe·MMS·CrisperWhisper 2.0·GLM-ASR-Nano·VibeVoice-ASR·Fun-ASR / 语音合成 18：Kokoro·Chatterbox·CosyVoice2·Fun-CosyVoice3·F5-TTS·Qwen3-TTS 1.7B·0.6B·VoxCPM·VoxCPM2·VibeVoice·VibeVoice-Realtime·Fish S2-Pro·Drama-3（35.9B-A3B）·Higgs-TTS-3·Zonos·OmniVoice·Dia·MOSS-TTS / 视频超分 3：SeedVR-7B·SeedVR2-3B·SeedVR2-7B / 全模态 9：Qwen3-Omni-30B-A3B（35.3B-A3B）·Qwen2.5-Omni 7B·3B·MiniCPM-o 4.5·2.6·Kimi-Audio-7B·GLM-4-Voice·Moshi·Baichuan-Omni-1.5——glorysdj 2026-12-16："TTS之上应该是omni模型，比如Qwen3-Omni-30B-A3B"）。语音两类 2026-12-16 起走 **HF API 全量扫描**（pipeline_tag=ASR/TTS 按 downloads 排序拉榜）+ 逐仓证据关补录，不再只靠人工点名；图像/视频/编辑同日按同法（text-to-image·image-to-image·text-to-video·image-to-video 四榜）刷出 +18 仓（glorysdj："图像/视频生成这些在刷一下模型，animate模型是不是也要算是视频生成的"→ animate 产出是视频、归视频生成：Wan2.2-Animate·Wan2.2-S2V·AnimateDiff 均入 video-gen 带）。数据按模态分存 `categories/{image-gen,video-gen,3d-gen,image-edit,stt,tts,video-upscale,omni}`，页面并成一组图。Omni 尺寸轴 0B→90B 分段刻度；Omni 模式下性能谱与 AA 谱整段隐藏（两家评测机构都不评扩散/DiT/音频生成模型，glorysdj 2026-12-16："omni-gen里的性能谱线都去除"），Omni 只剩时间谱 + 尺寸谱。🐻‍❄️

- **时间谱**：横轴 = 发布时间（2023–25 按年、2026 按季度），面积 ∝ 总参数量 🐻‍❄️
- **尺寸谱**：横轴 = 总参数（文本 0B→3T；Omni 0B→90B 分段刻度） 🐻‍❄️
- **性能谱**：纵轴 = llm-stats 推理 Elo（mu ± 95% CI 灰竖线）；只在文本生成显示 🐻‍❄️
- **AA 性能谱**：纵轴 = Artificial Analysis 智能指数（细灰线 = 最低 effort）；只在文本生成显示 🐻‍❄️

图上规则：模型色 = 家族品牌色、四图统一（各图靠背景色区分）；文本生成白名单家族各占一行、其余并入 Other 带（名字带 `家族名/` 前缀），Omni 全部家族钉行、无 Other（glorysdj 2026-12-16："family不是特别多，就不要other了"）；**Omni 纵坐标两级**：先按任务类别分带、自上而下 = world → motion → 3D 生成 → 视频超分 → 视频生成 → 图像编辑 → 图像生成 → 音乐生成 → omni → 语音合成 → 语音识别（glorysdj 2026-12-16 定的从下往上清单的倒序；空类别不出带），类别内再按家族一行（最新在前）、类别边界画分隔线、带底色按类别交替、每个类别带顶有一条 **task 标题行**（中文粗体 + 英文名小字两行，如 `▢ 视频生成` / `video-generation`，左计数列给该类别模型数，glorysdj 2026-12-16："纵坐标能显示具体是什么task的区域吗？""task中文名后保留英文名"）、家族名前挂形状前缀（跨类别家族如 Qwen 在图像/编辑/识别各占一行）；高亮圈 = 每家族最新一代（发布超 3 个月自动取消）；黄 chip = 钉行家族高亮模型，绿 chip = 名字带 "Flash" 且 6 个月内发布；全员标注（高亮粗体 + 小字，贪心避让零重叠）；Omni 图形状按模态：○ 图像 · ▢ 视频 · △ 3D · ◇ 编辑 · ⬠ 语音识别 · ⬡ 语音合成 · ✶ 视频超分 · ✦ 全模态（面积等效，text-gen 一律圆），形状图例是可点 chip——点暗哪个模态哪个就从图上隐藏（glorysdj 2026-12-16："可以点中来选择是否在图上显示"）；config 缺失的模型用虚线描边标记；hover 看参数、激活、热度、Elo、架构图。图宽随容器自适应（保底总宽 1720，更窄横向滚动）。快照 `assets/chart-*.png` 会滞后，页面每次打开现读 `web/data/models.json`。🐻‍❄️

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

## 推理框架图

横轴真实时间（坐标与谱系图共用）× 纵轴 GitHub stars，拆三张（≥10k 每 20k 一档 / 2k–10k 每 1k 一档 / <2k 每 500 一档；其中 <1k ⭐ 小仓只画与 Intel/Arc 相关或近 30 天涨星 ≥100 的，其余见表格）；纵轴刻度在左右两侧（图比屏宽、横向滚动时右缘也有刻度），宽度与谱系图四张恒一致；图下表格按当前 ⭐ 降序，四栏元数据 = 硬件平台 / 来源 / 支持模型 / 核心设计；hover 表格行 / 图例 / 线尾标签联动高亮；图高随可见系列数自动拉高（每条约 17px 线尾标签），全景 294 仓下标签零重叠。🐻‍❄️

数据口径：当前值与创建时间 = GitHub API 精确；历史 = web.archive.org 快照读数 + star-history.com SVG 曲线重建（±0.3k，页面读数带 ≈）。四栏只信各仓 README / 官方 docs 明文，出处记在 `web/data/frames_meta.json` 的 `evidence`，未明文一律标 `?`。页内可手动加框架（虚线系列，只存本浏览器）。🐻‍❄️
页面底部另有 **Insights**：8 张流行思路卡片（每条 = 正则命中 294 仓 `frames_meta.json` 明文栏 hardware/core_design 的仓数，页内实时算、随每日刷新变动，例证必须同样命中才显示）+ 值得关注表（近 30 天涨星 top10，与小图门槛同款 g30 计算；理由 = meta 核心设计栏明文第一句）。🐻‍❄️

## Agent 框架图

105 个热门开源 agent 框架（候选池人工圈定：首波 90 + 二波补 UI-TARS / UI-TARS-desktop / Mobile-Agent / LeRobot / openpi 5 仓 + 三波补 Skydive 平替线 freefall / open-skydive / OpenSky / DeskDive 4 仓 + 2026-12-22 四波补 Skydive 平替 Divemakeup / TipTour / icode-dive / MiniSkydive / open-skydive (Valen) / localdive 6 仓）。用法八类、形状 = 类别（图例/表格/线尾统一，形状条可点整类开关三张图）：○编排框架 53 · ▲Coding Agent 17 · ⬠Computer Use 15 · ▢低代码/平台 8 · ⬡记忆层 4 · ◆Browser Use 3 · ✦研究代理 3 · ✶Robot Use 2。与推理框架图同款三张图：big ≥100k ⭐（11）/ mid 20k–100k（51）/ small <20k（43），宽度与其它图恒一致、线尾标签自动避让零重叠；图下表格按当前 ⭐ 降序，四栏元数据 = 语言 / 来源 / 兼容模型 / 核心设计；hover 表格行 / 图例 / 线尾标签联动高亮；页底 Insights 9 张思路卡片（正则打在 `agent_meta.json` 明文栏上实时计数）+ 值得关注 top10（近 30 天涨星）。🐻‍❄️

数据口径：当前值与创建时间 = GitHub API 精确；历史 = star-history.com SVG 曲线重建（`tooling/gen_agent_data.py` → `web/data/agents.json`）。四栏只信各仓 README 明文，出处记在 `web/data/agent_meta.json` 的 `evidence`（README:行号 引证），未明文一律标 `?`。页内可手动加框架（虚线系列，只存本浏览器）。🐻‍❄️

## 方法 · 架构逆向四层证据链

① 官方 config.json → ② 参考实现源码（transformers / vLLM / SGLang）→ ③ ckpt 张量名单 + safetensors header 抽样（只 Range 读 header，**不下载权重**）→ ④ 跨框架比对。推导参数量与 ckpt `total_size` 字节级对账（`tooling/derive_<key>.py`，**diff 0 才算闭环**）。结论标注已证实 / 推断 / 未知。🐻‍❄️

## 数据与口径

- 架构图：[Sebastian Raschka — LLM Architecture Gallery](https://sebastianraschka.com/llm-architecture-gallery/) 🐻‍❄️
- config.json：官方仓库经 hf-mirror / ModelScope 抓取（国内直连） 🐻‍❄️
- 性能分数：[llm-stats](https://llm-stats.com) 免费 API 🐻‍❄️
- AA 智能指数：`tooling/fetch_aa.py` → `web/data/aa.json`（抓 artificialanalysis.ai 页面数据，只收 AA 评测过的模型） 🐻‍❄️
- 框架 stars：`tooling/gen_frames_data.py` → `web/data/frames.json`（本地 `WAYBACK=0` 跳过被墙的 Wayback） 🐻‍❄️
- Agent 框架 stars：`tooling/gen_agent_data.py` → `web/data/agents.json`（GitHub API 精确锚点 + star-history SVG 重建，两段式、`AGENTS_RESUME=1` 断点续抓） 🐻‍❄️
- Agent 元数据：`web/data/agent_meta.json` 手工采集自各仓 README 明文（evidence 带 README:行号 引证，未明文一律 `?`，不自动抓） 🐻‍❄️
- 框架分析：`tooling/gen_frame_analysis.py` → `web/data/frame_analysis.json`（release / RFC / 热门讨论 auto 抓 GitHub API；roadmap 与 feature 分析人工整理，只认明文） 🐻‍❄️
- 原则：数字只信官方 config / 模型卡，估算值标 `~`，拿不准标 `?`，不编造。 🐻‍❄️

## 每日更新与新鲜度

GitHub Actions（cron 03:30 UTC = 北京 ~11:30，常延迟几小时）：重抓图库、比对上游 config、刷日期与热度、重生成数据、刷性能分、刷框架与 agent 框架 stars，自动提交；org 巡检（`tooling/discover_new.py`）的新模型候选只进 run 摘要，**人工过目才入库**。五个 tab 顶部各一行「最后更新（北京）+ 更新者」，超 30 小时没刷标醒目提示。🐻‍❄️

## 更新模式（单模式刷）

每日 schedule 走**全链（= all）**；也可只刷其中一段：GitHub Actions 页 `workflow_dispatch` 选 `mode`，或本机 `tooling/update.sh <mode>`（同链同模式，`--no-push` 只本地 commit）。例：`gh workflow run update-models.yml -f mode=home`。🐻‍❄️

| 模式 | 触发 | 跑什么 | 耗时量级 |
|---|---|---|---|
| home | dispatch `-f mode=home` / `tooling/update.sh home` | 只 `gen_home_data`（主页总览 `home.json`） | 分钟级 |
| lineage | dispatch `mode=lineage` / `update.sh lineage` | `discover_new --apply` → `scrape_gallery` → `update_configs` → `fill_dates` → `fill_stats` → `gen_models_md` → `gen_web_data` → `fetch_perf`（+ org-watch 候选摘要） | 几十分钟 |
| frames | dispatch `mode=frames` / `update.sh frames` | `gen_frames_data` → `gen_frame_analysis`（294 仓 star 历史 + 框架分析 auto 块） | 1–2 小时 |
| agents | dispatch `mode=agents` / `update.sh agents` | `gen_agent_data`（105 仓 star 历史） | 约 1 小时 |
| all | 每日 schedule（等价 all）/ dispatch `mode=all` | lineage + frames + agents 全链 | 数小时 |

所有模式（含 home）末尾都跑 `gen_home_data` 收尾，总览数据恒与各 tab 一致。本机跑 frames/agents 需 gh 已认证 + 代理直连（star-history 偶发 403 用 `FRAMES_RESUME=1` / `AGENTS_RESUME=1` 再跑一遍补漏）。🐻‍❄️

周热点链是独立**第五模式**，不在上表 mode 内：`.github/workflows/update-hot.yml` 每周日 00:00 UTC + 本机 x_hot timer 每周日 10:00（北京），只刷 `web/data/hot.json`。🐻‍❄️

## 随 repo 的 skill

| skill | 干什么 |
|---|---|
| `.claude/skills/model-page/` | 模型图一个模型页的端到端生成（入库 → 证据链 + 字节对账 → 出图 → 接线 → 验收） |
| `.claude/skills/lineage-chart/` | 谱系图四张图的创建与更新（manifest 入库、尺寸口径、配色与标注规则、动态宽度、验收） |
| `.claude/skills/frames-chart/` | 框架图的创建与更新（双源 stars 数据、加框架三处同步、验收） |
| `.claude/skills/agent-chart/` | Agent 框架图的创建与更新（候选池口径、两段式 stars 数据、四栏 README 明文采集、验收） |
| `.claude/skills/frame-analysis/` | 框架分析 tab 的创建与更新（auto 三块抓取、人工 roadmap/feature 口径、加框架流程） |
| `.claude/skills/excalidraw-diagram/` | 本 repo 所有 excalidraw 图的渲染栈（已适配国内网络：`uv sync && uv run playwright install chromium && uv run python mirror_esm.py` 离线出图） |
| `.claude/skills/matrix-calc/` | 管线图/模型页里矩阵计算的标准画法（形状链 + FLOPs 全式） |

## 目录

```
categories/<category>/models/<family>/<model>/   # config.json + architecture.webp + source.md
categories/<category>/data/manifest.json          # 模型索引（唯一数据入口）
web/index.html                                    # 五个 tab 一站（纯静态）
web/data/                                         # models / perf / aa / frames / agents / meta 等生成数据
assets/                                           # README 快照图 + excalidraw 图源
tooling/                                          # 抓取 / 巡检 / 推导 / 生成脚本
```
