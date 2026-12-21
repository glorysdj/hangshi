---
name: lineage-chart
description: 行什「谱系图」tab（Tab 1，时间谱/尺寸谱/性能谱/AA性能谱四张图）的创建与更新——manifest 入库、尺寸口径、家族与配色注册、高亮/chip 规则、每日 CI、验收与已知坑。Use when 新增/更新谱系图里的模型或家族、修谱系图显示问题、回答"谱系图为什么没有/淡了/颜色不统一 XX"。
---

# 行什 · 谱系图（lineage-chart）

Tab 1 = 四张 SVG 图（`web/index.html` Tab 1，IIFE 从 `~line 316` 起）：**时间谱系**（x=发布日期，图示面积∝总参数）、**尺寸谱**（x=总参数）、**性能谱**（y=Elo，带 95% CI 竖线）、**AA 性能谱**（y=Artificial Analysis 智能指数，细灰线=最低 effort，数据 `web/data/aa.json` ← `tooling/fetch_aa.py`）——omni 模式只显示前两张（后两段整体隐藏）。
图上方类别切换按钮 `#c-text` / `#c-omni`（glorysdj 2026-12-16："除了text-gen以外的都是omni-gen，放在一起"）：**text-gen**（194 模型 / 53 家族）与 **omni**（116 模型 / 49 家族 = `categories/{image-gen 27, video-gen 29, 3d-gen 5, image-edit 11, stt 14, tts 18, video-upscale 3, omni 9}` 八目录行合并，见下文专节）。数据仍按模态分目录存（存证/tooltip 模型目录链按真实 `r.category` 拼），页面合并判定 `inCat = cat==='text-gen' ? r.category==='text-gen' : r.category!=='text-gen'`。`setCat` → `applyCat()+render()`；render 内 `pinAll = cat!=='text-gen'`——omni 全部家族钉行、无 Other 带；`TICKS_IMG` 换尺寸轴；**omni 模式 score/AA 两图整段隐藏且不画**（`applyCat` 把 `cap-score/chartwrap3/cap-aa/chartwrap4` 置 display:none，render 里 `if(cat==='text-gen'){drawScore();drawAA();}`；glorysdj 2026-12-16："omni-gen里的性能谱线都去除"），omni 只剩时间谱 + 尺寸谱两图。
铁律：**页面不手写谱系数据**。唯一数据源是各 category 的 manifest，页面只 `fetch('data/models.json')`。模型图 tab（Tab 2）是手写 JS，两边都要动才算一个模型入完库（见 model-page skill）。**omni 模型目前都只进了谱系图**，Tab 2 解剖卡未做。

## 数据管线（一图）

```
categories/<cat>/data/manifest.json          ← 人工/CI 维护，唯一入口
  + categories/<cat>/models/<family>/<key>/{config.json,architecture.webp,source.md}
        │  python3 -I tooling/gen_web_data.py
        ▼
web/data/models.json  + web/data/meta.json   ← 重生成物，别手改
web/data/perf.json     ← tooling/fetch_perf.py（llm-stats Elo，CI 每日）
web/data/aa.json       ← tooling/fetch_aa.py（AA 智能指数，页面 RSC 抓取；目前手动跑，未接 CI）
web/logos/brands.json  ← tooling/fetch_logos.py / sample_colors.py（家族 logo+品牌色）
        │  pages.yml：push web/** → 部署（artifact path 只有 web/）
        ▼
https://glorysdj.github.io/hangshi/
```

每日 CI `update-models.yml`（cron 30 3 * * * UTC = 北京 ~11:30，常延迟数小时）：scrape_gallery → update_configs → fill_dates → fill_stats → gen_models_md → **gen_web_data** → fetch_perf → gen_frames_data → **discover_new（只写 Step Summary，绝不自动入库）** → 自动 commit "auto: daily model/config/perf refresh"。

## Step 1 · 加/改一个模型（最常见的活儿）

1. 目录 `categories/text-gen/models/<family>/<key>/`：`config.json`（hf-mirror 抓）+ 可选 `architecture.webp` + `source.md`（来源、日期、官方标称、config 结构一行摘要）。key 小写连字符。
2. `categories/text-gen/data/manifest.json` 加条目（照抄现有字段）：
   `key, label（含官方标称尺寸 "Xxx (560B-A25B)"）, family, path, figure(null=无图), config(直链), date, dateSource('hf'), stats{downloads30d,likes,src}`。
3. 重生成：`python3 -I tooling/gen_web_data.py` → 看输出 `wrote N rows; 0 without size`。**"without size" 必须为 0**，否则该模型不进图。
4. `web/data/models.json` + `meta.json` 一起提交。

## Step 2 · 尺寸口径（诚实是底线）

优先级：`OVERRIDE_SIZE_B` > label 正则（`TOTAL`/`ACTIVE`/`KEY_SIZE`/`COMPACT`）> `KNOWN_SIZE_B` > config 结构估算 `cfg_sizes()`（会置 `actApprox`，页面显示 `~`）。
- 数字必须可 grep：官方模型卡 / README / config / ckpt header，三选一。拿不到就不写，`?` 好过编。
- VL 模型 config 套 `text_config`：`_flat()` 已解包。
- 官方标称与 config 估算冲突 → 进 `OVERRIDE_SIZE_B` 并在注释写清出处（例：`ling-3-1-flash 560/25`，config 估算低估激活因为 512 专家选 8 + 前 4 层 dense）。

## Step 3 · 发现新模型（org-watch）

`python3 -I tooling/discover_new.py`：扫 `ORGS` 里各 HF org `createdAt>SINCE` 的 repo，减掉 catalog（norm 去重）和 `SKIP` 噪音（量化/蒸馏/多模态周边），打印候选。
- **候选永远人工入库**，CI 只进 Step Summary。
- 新 org 盲区教训（两次踩坑）：MiniMax 的 HF org 是 **MiniMaxAI**（`MiniMax`/`MiniMaxIO` 查 API 返回空列表）；Ant/Ling 是 **inclusionAI**（曾不在名单）。加 org 前先 `curl "https://hf-mirror.com/api/models?author=<X>&limit=5"` 验证非空。
- 排除非 LLM：图像/视频/3D/编辑等生成模型不入 text-gen、入 omni 四模态目录（见专节；encoder 类例 LingSante-Pulse-1.0 输入是 [C,T]，哪边都不入）。
- **SINCE 窗口盲区**（2026-12-16，glorysdj 抓漏 MiniMax-H3）：`SINCE='2026-10-01'` 但 H3（text-to-video+同步音频，官方 tags 明文）createdAt 2026-07-28，巡检从未列出——发现非 text-gen 模型要**按 org 不限 createdAt 扫一遍**，别只信 SINCE 窗口；org 全集（MiniMaxAI 等）见上。

## omni 七模态目录（image-gen 20 / video-gen 20 / 3d-gen 5 / image-edit 9 / stt 14 / tts 18 / video-upscale 3，2026-12-16）

页面合并成「Omni 生成」一类（glorysdj："除了text-gen以外的都是omni-gen，放在一起"），数据仍分 `categories/{image-gen,video-gen,3d-gen,image-edit,stt,tts,video-upscale,omni}` 八目录、各自 manifest，结构与 text-gen 完全一致（label 带尺寸 token、config 用 hf-mirror resolve 直链或 null）。gen_web_data 自动发现类别目录（`for cat_dir in sorted((ROOT/'categories').iterdir())`），加新目录不用改工具。
**形状区分**（glorysdj 2026-12-16："image-gen 和 video-gen 以及其他的类别用不同形状的点来表示模型"）：`el` 助手后有 `SHAPE`/`polyPath`/`shapePath`/`marker()`——圆=图像 · 方=视频 · 三角=3D · 菱形=编辑 · 正五边形=语音识别 · 正六边形=语音合成 · 十二点六角星=视频超分 · 四角星=全模态（omni），text-gen 一律圆；画点处统一走 `marker()`，形状**面积等效**（方边 0.886R、三角外接 1.554R、菱形半对角 1.253R、五边形外接 1.148R、六边形外接 1.100R、六角星外径 1.380R×内径 0.55、四角星外径 1.666R×内径 0.4（面积 2.828·Ro·Ri=πR²，8 顶点 8 段 L）——鞋带公式实测面积比 ≈1.00）；虚线描边照常套在形状上。加新模态目录时记得进 `SHAPE` 表 + 图例 `TASKCN/TASKEN/SHAPEG` 三张表。
**可点图例**（glorysdj 2026-12-16："不同的task图示在图上显示出来，可以点中来选择是否在图上显示"）：`#shape-legend` 由 `buildShapeLegend()` 按 `Object.entries(TASKCN)` 建 chip（glyph+中文名+英文名，现 8 个；加类别只需进 TASKCN 表）；点击 toggle `hiddenTasks`（Set of category）→ `paint()`（点暗 = opacity .35 + line-through）→ `applyCat()+render()`；`applyCat` 里 `placed` 过滤 `!hiddenTasks.has(r.category)`——隐藏后 `#meta` 计数同步减。omni 家族钉行：**`pinAll` 全家族各占一行、无 Other 带、label 无 `Family/` 前缀**（glorysdj 2026-12-16："因为family不是特别多，就不要other了，都显示为具体的family"；TOP_OMNI 已删，钉行白名单只剩 `TOP_TXT` 供 text-gen）。
**两级纵坐标**（glorysdj 2026-12-16："纵坐标先按任务类别（从下往上分别是STT(ASR)，TTS，omni，music-generation，image-generation，image-edit，video-generation，video-upscaling，3D-generation, motion, world）分，再按family分"）：omni 的 y 轴 = 类别带 × 类别内家族行。实现：`CAT_UP`（上面清单的**倒序**=自上而下，含预留的 music-gen/omni/motion/world，`catsPresent` 过滤空类别）；带键是 **`"类别::家族"` 复合键 `bandKey(r)`**——同一家族跨类别（qwen 在 image-gen/image-edit/stt、bytedance 在 video-gen/video-upscale、minimax 在 image-gen/video-gen…）**各占各的带**，`fams` = 每类别过滤 `topFams`（类别内仍按 famLatest 降序、名字升序）；`bandIdx(r)` 收**行对象**（别退回按家族名 indexOf，会把跨类别家族塞进第一条匹配带）；`keyFam/keyCat` 拆复合键——**keyFam 对非复合键必须原样返回**（曾用 `slice(lastIndexOf('::')+2)`，-1 时把 `'other'` 切成 `'ther'`，text-gen 钉行/Other 带全坏）。画带上：底色按**类别**奇偶交替（不是按行）、类别边界画 `L-46→L+span` 分隔线（stroke-opacity .5）、家族名前挂 `SHAPEG` 形状前缀（"▢ Wan"）。**task 标题行**（glorysdj 2026-12-16："纵坐标能显示具体是什么task的区域吗？"）：每类别带首行前插 `HDR=26px` 两行标题行（`HDR = pinAll?26:0`，text-gen 恒 0 不受影响）——`catStart(i)/cellH(i)/rowTop(i)` 三件套把"单元顶 bandTop（含标题行）"与"家族行顶 rowTop"分开，**几何计算（yrow/标注带约束/Other 带 lane）一律用 `rowTop`，只有画标题和分隔线用 `bandTop`**；标题两行右对齐 `L-14`：`text.catlab`（粗体 12px 中文 "▢ 视频生成"）+ `text.caten`（`TASKEN` 英文名小字 10px，glorysdj："task中文名后保留英文名"；措辞跟 glorysdj 清单走：`STT (ASR)`/`video-upscaling`/`3D-generation`…），`x=10` 计数列给该类别模型数；图例 chip 文案也带英文名（`TASKCN+TASKEN`）——⚠️ `text.famc` 现在同时含家族行计数与类别标题计数（现 8 条；求和 = 2×模型数）。
**stt/tts/超分入库口径**（2026-12-16 新增三类）：这类仓常 pth-only、无架构 config——
- 参数量按**命名明文 tier**：官方尺寸 token 出现在 README 正文/ckpt 文件名即可（CosyVoice2「25hz CosyVoice2-0.5B released」README:59、SeedVR2「SeedVR2-3B/7B」标题+`seedvr2_ema_3b.pth`、Parakeet README:789「600 million parameters」、Kokoro README:9「82 million parameters」、whisper README:481 表「large-v3 | 1550 M」+API safetensors F16 1,543,490,560 双证、chatterbox README「500M/0.5B Llama backbone」+header t3_cfg 532.4M 对账、F5-TTS header `ema_model` 337,096,836）。**只有类比没有精确值一律 DROP**（SenseVoiceSmall「similar to Whisper-Small」、ChatTTS/fish-speech-1.5 无明文；VEnhancer 只有第三方转仓、Upscale-A-Video 官方无 HF 仓、dia/MiniMax-Speech 无公开权重）。
- **HF API 401「Invalid username or password」= 仓不存在**（未认证对不存在的仓返回 401 不是 404）→ 用 search API `curl "https://huggingface.co/api/models?search=<name>"` 找官方 org：SeedVR 系列官方 org 是 **ByteDance-Seed**（ByteDance/… 401）。
- 多模块仓只算骨干：chatterbox 整 pipeline ≈0.80B（t3 503.4M + s3gen 264.0M + ve 1.4M），s3gen/ve 按 VAE/encoder 剔除先例不计；Qwen3-ASR 取整仓 2.35B（audio encoder+LLM），命名 1.7B 是 LLM 骨干、source.md 写清。
- label 陷阱再现：TOTAL 正则左取首数字——「Qwen3-ASR-0.6B (0.94B)」会解析成 0.6 → 改名 **「Qwen3-ASR Small (0.94B)」**；小写 `0.6b`、`82M` 不匹配 `[BT]` 天然安全。CosyVoice 根 config=`{}` 占位 → config=null 虚线（<100B 警惕规则又抓一例）。
- **HF 全量扫描波**（2026-12-16，glorysdj："GLM-ASR-Nano…等等为何缺失？是不是到huggingface完整扫描的"——此前 stt/tts 只人工点名，确实没扫过榜）：stt 4→14 / tts 4→18 共 +24 仓，omni 65→89 模型 / 25→37 家族。方法：`curl "https://huggingface.co/api/models?pipeline_tag=<automatic-speech-recognition|text-to-speech>&sort=downloads&limit=120&expand[]=downloads&expand[]=likes&expand[]=safetensors"` 拉榜 → 逐仓再 probe `expand[]=safetensors&expand[]=createdAt&expand[]=gated` → 证据关入库。**HF API `safetensors.parameters` 按 dtype 求和 = 认可证据源**（与 header 求和同级；多 dtype 相加：drama-3 BF16 3.69B + F8_E4M3 32.21B ≈ 35.9B，README:105「35B parameters, 3B active」双证）。仓名标称 ≠ 整仓求和的四个进 `OVERRIDE_SIZE_B`：voxtral 4B→4.43 / qwen3-tts 1.7B→1.92 / 0.6B→0.91 / higgs 4b→4.65（否则 TOTAL 左取标称值）。只收官方 org，**gguf/onnx/mlx-community/Xenova/handy-computer/tts-hub 等转仓一律挡掉**；org 盲区又踩：`OpenBMB/VoxCPM` 401 → search 找到 **openbmb**（小写），nyralabs = Crisper 改名（README 链接 github.com/nyrahealth）。**旧 DROP 记录要复核**：dia 曾因无公开权重 DROP，`nari-labs/Dia-1.6B-0626` 现已公开（API 1.61B）→ 回收入库。家族口径：`cosyvoice` 更名 **`funaudio`**（FunAudioLLM org：CosyVoice2 + Fun-CosyVoice3 + Fun-ASR 同一行，目录随之 mv）、GLM-ASR 复用 text-gen 的 `glm` 家族取色、VoxCPM 用 `openbmb`、MMS 用 `meta`、Voxtral 用 `mistral`。Fun-ASR「approximately 800M parameters」README:108 明文 → 0.8B；cohere-transcribe gated=auto（需登录同意，权重公开）仍收。
- **omni 全模态类别波**（2026-12-16，glorysdj："TTS之上应该是omni模型，比如Qwen3-Omni-30B-A3B"）：`CAT_UP` 里预留的 `omni` 带正式进图——新目录 `categories/omni/` +9 模型（Qwen3-Omni-30B-A3B 35.26B-A3 / Qwen2.5-Omni 7B→10.73·3B→5.54 / MiniCPM-o 4.5→9.37·2.6→8.67 / Kimi-Audio-7B→9.77 / GLM-4-Voice→9.54 / Moshi→7.69 / Baichuan-Omni-1.5→11.02），omni 89→98 模型 / 37→39 家族。尺寸全部 HF API safetensors 整仓求和（多 dtype 相加：Qwen2.5-Omni F32 449M + BF16 10.28B）；标称≠整仓的四个进 OVERRIDE：qwen3-omni 30B→35.26（激活 3 = 命名 A3B 明文）/ qwen2.5-omni 7B→10.73·3B→5.54 / kimi 7B→9.77（7B 指 LLM 主干）。形状 **四角星 ✦ `fourstar`**（验收分类器补 `split('L').length===8` 桶）。口径记 source.md：GLM-4-Voice 只计 9b 主干仓（tokenizer 另仓 0.36B、decoder 仓无 safetensors）；Moshi 官方仓 `kyutai/moshiko-pytorch-bf16`（单 model.safetensors 15.4GB bf16=7.69B）无根 config.json → config=null 虚线；org 盲区：`Baichuan-Omni-1.5` 404 → slug 点变 **d**（`baichuan-inc/Baichuan-Omni-1d5`）。DROP：Step-Audio-2 旗舰不在 HF（只有 mini ~400dl 仓）、MiniMax-Speech 只有转仓。家族复用 qwen/minicpm/kimi/glm，新注册只 kyutai/baichuan 两个（FAM_NAME）。
- **图像/视频刷新波**（2026-12-16，glorysdj："图像/视频生成这些在刷一下模型，animate模型是不是也要算是视频生成的"→ **animate 产出是视频、归 video-gen**）：四榜扫描 `pipeline_tag=text-to-image|image-to-image|text-to-video|image-to-video&sort=downloads&limit=100` + 逐仓 probe，image-gen 20→27 / video-gen 20→29 / image-edit 9→11（+18 仓，omni 98→116 / 39→49）。入：qwen-image-2-1 7.12 / z-image-turbo 6.15（org **Tongyi-MAI**，基座 Z-Image 同尺寸不重复入）/ hunyuan-dit-v1-2 1.5 / chroma1-hd 8.9 / ernie-image 8.0 / lumina-image-2-0 2.61（**官方 org 是 Alpha-VLLM**，unsloth 转仓 dl 10 万不收）/ flux-3-image-klein 5.5（BFL 新代，gated→config null）；wan2-1-i2v-14b-720p / wan2-2-i2v-a14b / vace-14b·1.3b / s2v-14b / **animate-14b**（17.27 整仓、官方权重实锤）/ animatediff-v1-5（guoyww 官方，**口径=仓内 motion module 0.45B**，SD1.5 主干不在仓、同 Chatterbox 主干先例）/ ltx-2-5 18.99（主仓 gated，证据取 -Diffusers 仓求和）/ framepack-i2v-hy 12.87（lllyasviel 官方）；joyai-image-edit 16.26（jdopensource）/ firered-image-edit-1.0 20.43（FireRedTeam=小红书）。**wan 家族尺寸口径 = 官方标称 DiT**（14B / 28.6B-A14B，与既有 wan 行一致；整仓求和含 T5 会在 source.md 注明）。⚠️ **HF API safetensors.parameters 对多专家仓会低估**：Wan2.2-I2V-A14B 报 14.29B，tree 实测 transformer/ + transformer_2/ 各 57.16GB fp32 = 14.29B×2 → 28.6B-A14B（t2v 行 28.6 同源）。DROP 留档：Pika-Labs/Pika-H3-Flex（33.12B 与 MiniMax-H3 分毫不差、改名转仓嫌疑）、Mochi（Genmo 官方仓已消失、只剩 Comfy 转仓）、Krea-2/Seedance/Seedream（无官方权重）、AnimateAnyone/MagicAnimate（官方权重从未发布，只有 dl=0 转载仓）、MOVA/LTX-2.3/SkyReels/Vchitect/Open-Sora 周边（无 safetensors 参数证据或 dl 个位）、SD1.5/SD2（2022 发布，时间轴 2023 起外）。新 FAM_NAME：tongyi / lodestones / alpha-vllm / jd / fireredteam / guoyww / lllyasviel（brands.json 色未补，走 colorOf 生成色）。
**参数量三级口径**（每仓 source.md 必须写证据）：
1. **safetensors header 法**（首选，不下载权重）：GET `<id>/resolve/main/<file>` 带 `Range: 0-7` → 8 字节 LE 头长 → header JSON → Σprod(shape)。只算骨干（`transformer/`/`unet/`/`dit/`），剔除 text_encoder*/vae/tokenizer/fp16·fp8 副本与捆绑异仓权重（open-sora-v2 捆绑 flux1-dev 11.9B、stepvideo 的 step_llm 21B、hy3 的 reprompt/VLM encoder 都不计；多导出同骨干不累加：hyvideo-1.5 各分辨率变体、flux2-klein-4b 单文件版、MiniMax-H3 的 `transformer_ref/` 与 `FL2VA/`+`Ref2VA/` pipeline 副本）。
   **按张量名前缀聚合**（2026-12-16 新方法）：单文件混装骨干与别的模块时，tensor 名按 `.`/`/` 切前缀分桶求和——Hunyuan3D-2 整文件 2.464B 与官方 1.1B 的矛盾由此解开（conditioner.main_image_encoder 1.1365B + vae 0.2015B，骨干 `model.*` = 1.112B 对上官方）；MiniMax-H3 只算 `transformer/` 33.1230B（README:151 明文 "33B-parameter dense"），Qwen3-VL-32B text_encoder（README:127 明文）/ audio_vae / video_vae 剔除。
2. **gated 仓**（FLUX.1/2-dev·kontext·klein-9B·Fill、SD3 medium/3.5-large、Cosmos-Predict2/2.5 —— token 也 401/403）：模型卡 HTML 明文（`curl https://huggingface.co/<id>` 公开可读，`Number of model parameters:` 给精确数，`<meta name="description">` 也常带明文尺寸）或 HF API `?blobs=true` 的 `safetensors.parameters`（只统计骨干子模块，与 header 法口径天然一致）。
3. **.pt-only 仓**（HunyuanVideo、Cosmos-Predict2.5 无 safetensors）：README/模型卡明文精确计数（hy3.5 14,368,048,004）。三级都拿不到 → 不入库（pixart-alpha、videocrafter2、TripoSR（.pt-only 无明文）、InstantMesh（无权重无明文）、Hunyuan3D-2.1（无 DiT 权重无明文）即因此 DROP；官方仓已删除的（Direct3D-S2/CraftsMan/UniReal/ICEdit/LGM）一律不收，第三方转仓不算数）。
**坑**：
- 占位 config：HunyuanVideo / HunyuanImage-2.1 / Step1X-Edit 根 `config.json` 只有 `{"Name"…}` / `{"model_name"…}`，不是架构 config → 不入库、manifest config=null（虚线描边），别被 "config ok" 的抓取成功骗了（按字节数 <100B 警惕）。反例：TRELLIS 的 ckpt sidecar `ckpts/*.json`（`{"name":…,"args":{…}}` 自定义格式）是真架构 config，可当 config 入库。
- MoE 旗标来源：HiDream-E1 label 无 -A，但 transformer config 有 `num_local_experts` → `cfg_moe()` 自动置 moe（官方只明文 17B、激活无明文 → active 空）。
- label 解析陷阱：TOTAL 正则从左取首个数字——"Wan2.2-T2V-A14B" 会解析成 14；"BAGEL-7B-MoT" 会解析成 7 → 名字部分去掉尺寸 token 写成 **"Wan2.2-T2V (28.6B-A14B)" / "BAGEL MoT (14.6B-A7B)"**（总量 header 和、激活 A，moe 自动）。"MiniMax-H3 (33B)" 安全：`3` 后紧跟 `-` 不匹配 TOTAL。
- 页面几何：`TICKS_IMG=[0,1,2,4,6,9,14,22,35,55,90]` 必须与 TICKS **同 tick 数**（11 刻度 / 10 格）才保 `seg=0.7·segT` 对齐；`xpos(v,x0,seg,ticks)` 是通用轴映射；`TMAX`（score/AA 的圆半径基准）与 `szfOf` 分母都随 `cat` 切（文本 3000 / omni 90）。曾做过五类别 + `TICKS_3D`（0→4）版本，omni 合并后删——3D 五个 0.6–4B（以及多数 stt/tts/超分在 0.08–9B）挤 0→90 轴左端是接受现状，116 模型全员标注仍零重叠（drama-3 35.9B 与 Qwen3-Omni 35.26B 是音频/全模态侧仅有的两个到轴右半的）。
- 新家族色未进 `brands.json` 时 `colorOf` 退回生成色，能画但不成体系——后续给 omni 家族补 logo+品牌色（microsoft/bytedance/omnigen/pix2pix + 音频波新入的 whisper/crisper/funaudio/kokoro/chatterbox/f5-tts/openbmb/fishaudio/bosonai/zyphra/k2fsa/narilabs/moss 等；glm/meta/mistral/cohere/qwen/nvidia 已有 text-gen 色可复用）。
- 热度字段：HF API 的 **`downloads` 就是近 30 天数**（`fill_stats.py` 用它写 `downloads30d`）；个别仓 `downloadsLast30d` 为 null 但 `downloads` 有值（MiniMax-H3/H3-Image 两案）。

## Step 4 · 加一个家族要同时改四处

1. `tooling/families.py` `FAMILIES` 子串表（scrape 自动归类用，漏了会进 `misc`）。
2. `tooling/gen_web_data.py` `FAM_NAME`（谱系图前缀/tooltip 家族名）。
3. `web/index.html` `TOP_TXT`（text-gen 钉行白名单；不加就挤进 "Other" 共享带、label 带 `Family/` 前缀）。**omni 不用白名单**——`pinAll` 把全部家族钉行、无 Other（2026-12-16 glorysdj 定，TOP_OMNI 已删）。
4. `web/logos/` 放 logo + `brands.json` 写品牌色（`fetch_logos.py`/`sample_colors.py`）。`colorOf` 缺色会退回生成色。

## Step 5 · 配色 + 背景 + 淡显（"颜色不统一"类问题的答案都在这）

- **四图统一家族品牌色**：`fillFor = (fam, chart) => colorOf(fam)`（glorysdj 2026-12-12 定：模型色跨四图一致，靠背景色区分图；旧的 `HEX2HSL/FAMS/TINT` 三套色窗映射已删，**别加回去**）。`fillFor` 保留 `(fam, chart)` 签名，将来要按图配色再改一处。
- **区分四图靠背景**：CSS `--bg-time/--bg-size/--bg-score/--bg-aa` + 网格线 `--g-*`，挂在 `#chartwrap2/#chartwrap/#chartwrap3/#chartwrap4` 四段上；各图 caption 的 `色系 = 家族品牌色（四图一致）` 字样同步。
- **宽度动态（glorysdj 2026-12-12："宽度用百分比不要固定大小"）**：`segT = max(200, (hangshiAvail()−L−R)/7)`，`seg=0.7·segT`，`spanT=7·segT`——`hangshiAvail()` 是 Tab1/Tab3 共用宽度探针（量 `#chartwrap*`/`.framewrap` clientWidth，tab 隐藏时按页面几何退回推导）。每次 `render()` 内 `setSeg()` 重算；resize 防抖 200ms 重画。`L=170, R=30`（score/AA 内部 `L2=170, R=30`），保底**总宽 1720**（`span = max(1720, avail) − L − R`，不是 segT 夹 200），更窄走 `#chartwrap*` 的 `overflow-x:auto`。Tab3 框架图 `L=50, R=270`——两边 L+R 不同（200 vs 320），**靠同一下限 1720 保证同宽**（1920 视口实测六图全 1822）。旧的固定常数演变（140/200→×1.5→×1.1→×0.99×0.99=323.433）已废，别再写死宽度。
- **纵坐标只在左侧（glorysdj 2026-12-12 定）**：曾按"所有图纵坐标出现在两侧"给谱系图加过右侧家族名/刻度镜像，当天下令回退（"框架图保留此修改，谱系图放弃"）——**别给 Tab1 加右侧纵坐标列**；框架图（Tab3）的右侧刻度列保留。
- **config 缺失**（官方发布但权重未放，如 MiniMax M4）：`hasConfig false` → **不降透明度**（会让同家族颜色跳变），改在各画图处（`drawAxis` 的时间/尺寸、`drawScore`、`drawAA`）加虚线描边 `stroke=var(--text-secondary), width 1.4, dasharray 2.6 2.2`；图例同款（虚线圈 swatch）。排查"某家族颜色不统一"先数 `circle[stroke-dasharray]` 对不对。

## Step 6 · 高亮 / chip / 淡显规则（index.html ~503-545, 404-409）

- 高亮 `hl`：date 模式取家族"最新一代"（最新日期 −45 天窗口内、≤6 个）；pop 模式取热度 `pop=downloads30d||likes*1000` 前 3。共同硬门槛 **`CUTOFF` = 发布 ≤90 天**——三个月前的模型一律不高亮、不画高亮环（高亮只影响粗细/chip/光环，**不再是标注的门槛**）。
- **全员标注**（glorysdj 2026-12-12："图上尽可能都显示模型的名字"）：四图每个点都尝试放标签，贪心避让——**全局两遍**：先放全部 hl（粗体 `hllab`+chip，新→旧），再放全部普通标签（小字 `modelab`，新→旧）。曾经外层按家族分组导致 hl 优先只在家族内生效、后处理家族的 hl 压过先处理家族的普通标签（2026Q4 右缘重叠 2 对），已改全局两遍。标签彼此绝不重叠，第一遍躲开其它点，躲不开也画（显示优先），全撞才丢普通标签。性能谱/AA 谱走共用放置器 `placeLabels`（候选网格 右/左×oy±52×step≤150 + leader line >20px）；时间/尺寸谱用自己的带行版（候选→放宽躲点→宽场 step≤230→带内 forced→逃带 forced 五级 fallback）。宽容器下基本 100% 全标；保底 1720 窄态可丢个位数普通标签（2026Q4 右缘堆积），重叠仍须 0。
- 同尺寸去重：±30% 以内只留更新的那代拿标注。
- chip：黄 = `hl ∧ family∈TOP`；绿 = label 含 `flash`（不分大小写）∧ 发布 ≤6 个月（`NOW6M`）。
- 尺寸谱时间轴圆半径 `szfOf = clamp(√(min(totalB,3000))/√300, 0.5, 2.2)`；hit 圈半径 `max(13,10·szf+3)`。

## Step 7 · 数据新鲜度（三个 tab 各一行 genline）

口径（glorysdj 2026-12-10 定的）：**只要一个"最后更新时间 + 更新者"**，不要 age/perf/CI 说明那套长文案；超 30 小时没刷才追加 `.late` 标注。
- 谱系图 `#genline`：`meta.json.generated`（gen_web_data 写，北京时间戳）+ `meta.json.by`（`GITHUB_ACTIONS` 环境变量 → `GitHub Action`，否则 `Ice Bear`）。
- 模型图 `#genline-fwd`：`index.html` 自身 Last-Modified（HEAD 请求，CI 从不改这个文件）→ 固定标 `Ice Bear`。
- 框架图 `#genline-frames`：`frames.json.generated` + `by`（gen_frames_data.py 同样写 by）。

## Step 8 · 验收（每次入库都跑）

```
python3 -I tooling/gen_web_data.py                     # rows 数 + "0 without size"
python3 - <<'EOF'  # models.json 里核对新模型的 totalB/activeB/actApprox/hasConfig
```
本地预览：`cd web && python3 -m http.server 8021` → `http://127.0.0.1:8021/`（先跑 `python3 -I tooling/sync_figures.py`，不然 tooltip 图 404）。
无头验收用 excalidraw skill 现成的 playwright 环境：`cd .claude/skills/excalidraw-diagram/references && uv run python -I /tmp/chk_omni.py`（chromium 已装；/tmp 脚本重启会丢，按下面断言重建）。断言清单（两类别 + 回到 text-gen 共三轮：点 `#c-text`/`#c-omni` 切换后重测；text-gen 断言全圆无 path、Other 带在场；omni 断言 `#chart path` 形状计数——**分类器：d 含 `H`=方=video-gen / `split('L').length` 3=三角=3d-gen、4=菱=image-edit、5=五边=stt、6=六边=tts、8=四角星=omni、12=六角星=video-upscale**、`cap-score/chartwrap3/cap-aa/chartwrap4` 四段 display:none、可见图等宽（omni 只有两图进等宽集）、图例 8 chip + 点暗 `button[data-task="stt"]` 后五边形=0 且 meta 减去该类别模型数再点恢复、**`text.fam` 序列 == 从 models.json 复算的两级带序列**（CAT_UP 在场类别自上而下 × 类别内 famLatest 降序，标签带形状前缀如 `"▢ Wan"`；行数是 `(类别,家族)` 对数——跨类别家族重复出行——且无 "Other"）、类别分隔线数 = 类别数−1（`x1=124` 的 `line[stroke-opacity=.5]`）、`text.catlab` 标题行 = 在场类别数且文字/顺序 == `SHAPEG+TASKCN` 拼出的预期序列、`text.caten` 英文名行 == `TASKEN` 序列、MiniMax-H3 标注在场）：① `#meta` 模型数 ② 每张图 `[stroke-dasharray]` 计数（omni 形状是 path，别再用 `circle[...]`）= 该图出现的 `hasConfig:false` 模型数（四图模型数不同，虚线数允许不等）③ hover 透明 hit 圈（`circle[fill="transparent"]`）：`page.evaluate` 里只有 JS 的 `scrollIntoView()`，`scroll_into_view_if_needed` 是 playwright API、写进去必报错；tooltip 用向 hit 圈 `dispatchEvent(new MouseEvent('mouseenter',{clientX,clientY}))` 触发最稳 → `#tip` display:block 且 `#tip img.naturalWidth>0`（figure:null 的模型没 img 属正常）④ `#genline/#genline-fwd/#genline-frames` 三行有时间戳 ⑤ console errors 空 ⑥ 四图 `width` 属性彼此一致、且=容器可用宽（1920 视口 1822；窄窗保底 1720），并与框架图两表同宽⑦ 标注覆盖：每图 `text.hllab + text.modelab` 数 = 该图点数（全员标注）；`text` 标签 getBBox 两两相交（2px 容差）应为 0 对。**性能谱没有新模型是正常**——perf.json 没有它的 Elo 就自动缺席；**AA 谱没有某模型也正常**——aa.json 只收 AA 评测过且有分的。

## 已知坑（2026-12 盘点）

1. **tooltip 架构图**：src 是 `categories/${r.figure}`（相对站点根，勿写 `../`）。`pages.yml` 部署前有一步 "Ship architecture figures"：`find categories -name architecture.webp -exec cp --parents {} web/ \;`（~18MB/105 张进 artifact）。本地预览要先跑 `python3 -I tooling/sync_figures.py`（产物 `web/categories/` 已 gitignore，别提交）。
2. **org 名盲区**：见 Step 3，MiniMaxAI / inclusionAI 两案。
3. Raschka 图库对新模型收录滞后；模型卡里的图常挂内网 CDN（`intranetproxy.alipay.com` → 不可达），`figure:null` 就行。
4. "谱系图没发现新模型"三连问排查顺序：① 在 manifest/models.json 吗 ② `totalB` 有值吗 ③ 性能谱的话 perf.json 有 Elo 吗；都过了还"看不见"多半是 90 天高亮门槛让它没标注、没光环。
5. "某家族颜色不统一"：2026-12-10 已修——config 缺失改用虚线描边（Step 5），家族色不再跳；若又见淡圈，是回退了这个改动。2026-12-12 glorysdj 又把四图模型色统一成品牌色（旧"跨图色窗不同是设计"作废）——若四图同家族颜色又不一样，是有人把色窗加回来了。
6. CI 自动 commit 会抢 push：提交前 `git fetch && git rebase origin/main`。push 失败别反复重试，本地攒 commit 网络稳了一次推。
7. **AA 性能谱**（2026-12-12 上线）：`tooling/fetch_aa.py` 抓 `artificialanalysis.ai/models/releases` 的 Next.js RSC payload（`self.__next_f.push`，官方 API 付费 401）。匹配只用**精确 norm() + ALIAS**，禁前缀匹配（曾把 Step 5→Step-5-Preview、Qwen4 Max→Qwen4 35B-A3B 等 7 对不同模型粘错）；脚本对结构变化和 key 重复都 assert/sys.exit 硬失败，绝不写半份数据。AA 会清掉已弃用模型的分数（含 DeepSeek 旧版本）→ 图上无点是常态，不许编分补上。fetch_aa.py 尚未接进每日 CI（Ice Bear 建议接，等 glorysdj 点头）。
8. **时间谱 forced-hl 逃带避让失效**（2026-12-16 修）：带行放置最后一级"逃出家族带"的避重叠条件曾误写成 `q[1]>by1+2`（应为 `q[1]<by1+2`），等于几乎不避让，194 模型下实测 1 对重叠（LFM3-1.7B ⟂ Recursive-Flint）。修条件 + 加宽搜索场（oy±156 / sx≤320）后 0 对。若时间谱又冒出重叠对，先查这里。对照法：`git archive HEAD web | tar -x -C /tmp/ig/old` 起两个端口跑同一脚本，能区分"存量 bug"与"本轮回归"。

## 提交规范

中文 commit message（照 repo 历史风格），**不加任何 Claude 署名**；数据重生成物（models.json/meta.json）与 source 改动同一 commit。
