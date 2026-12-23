---
name: frames-chart
description: 行什「推理框架图」tab（Tab 3，开源推理框架 GitHub stars × 时间三图；原名「框架图」，2026-12-17 改名）的创建与更新——gen_frames_data.py 双源数据（GitHub API + Wayback + star-history 重建）、加框架的三处同步、颜色槽/表格/手动上图规则、验收与坑。Use when 新增/更新推理框架图里的框架或 stars 数据、修框架图显示问题、回答"框架图多久没更新/颜色怎么对不上"。
---

# 行什 · 推理框架图（frames-chart）

Tab 3 = GitHub stars × 时间折线，拆三张 SVG（**≥10k ⭐ 每 20k 一档 / 2k–10k ⭐ 每 1k 一档 / <2k ⭐ 每 500 一档**——<2k 单独一张是 glorysdj 2026-12-15 全景扫描后定的；一档基础高 `HB=58`；`yscale()` 里按可见系列数自动拉高 `stepH=max(HB,(n×17+12)/档数)`——线尾标注避让是 17px/条，系列一多（66 仓全景时小图 54 条）58/档装不下，必须保证净高 ≥ n×17。**<1k ⭐ 小仓上小图有门槛**（glorysdj 2026-12-15）：只画「与 Intel/Arc 有关」(`INTEL_ARC` 人工集合) 或「近30天涨星≥100」(`FAST30`，`g30()` 从 history 算) 的；≥1k 照旧全画、手动系列照画；被挡的小仓不上图例、只留在表格。294 仓全景下小图 51 条线（挡掉 187 条）。x 轴与谱系图共用坐标结构（2023–25 按年、2026 按季度），**宽度动态：`segT=segQ=max(200,(hangshiAvail()−L−R)/7)`，与谱系图同一公式**（Tab 3 `L=50, R=270`，Tab 1 `L=170, R=30`，两边 L+R 不同但保底总宽同 1720 → 六图永远同宽，见已知坑 6），图例点击过滤、线尾直接标注（`R=270` = 右侧纵坐标刻度列 ~40 + "名字+当前 ⭐"列，标注 x 钉死在 `L+spanX+56`——曲线收在"今天"不在右缘，跟端点走会撞刻度列）、表格视图带四栏元数据。**第四张总览气泡图 `chart-frames-ov`**（glorysdj 2026-12-23 要求"类似谱系图"）：纵轴 = frames_meta 的 kind 带（类别中文标签，带内每仓一行按名称，未分类/手动系列垫底），x = 创建日（复用同一 setSeg/L=50/R=270 几何 → 七图同宽），圆半径 = `4+11×(log10(stars+10)−1)/4`（**对数缩放**——glorysdj "点都太小了"：√/正比在 1→100k+ 跨度下小仓只剩 2px，不许退回纯比例），hover 复用 `#ftip`：简介=desc→退 meta 核心设计首句→?，内嵌 sparkline 画 history。`drawOv()` 挂在 `drawAll()` 尾部、`setHl` 带 `ovHl(i)`、init 换空 svg 列表含它、监听用 `svg.__ovWire` 只挂一次。页面代码：`web/index.html` Tab 3 IIFE（`~line 2164`）。

## 数据管线

```
tooling/gen_frames_data.py（REPOS 名单 + gh api + star-history + Wayback）
        ▼
web/data/frames.json      {generated, by, source, repos:[{repo,short,url,stars,created,desc,history:[[date,stars],…]·}]}  ← desc=GitHub description（2026-12-23 加，总览图 hover 简介用）
web/data/frames_meta.json {generated, source, meta:[{repo,short,kind,hardware[],origin,models[],core_design,evidence}]}  ← 人工采集
        ▼ 每日 CI update-models.yml（continue-on-error，auto commit）；pages.yml 部署 web/
```

新鲜度行 `#genline-frames`：`frames.json.generated` + `by`（`GITHUB_ACTIONS` → `GitHub Action`，否则 `Ice Bear`），与谱系图/模型图同款一行（glorysdj 2026-12-10 定的口径：一个时间 + 更新者，超 30h 才标 `.late`）。

## 数据口径（灵魂：精度要分层说清）

- **当前值 / 创建点**：GitHub API（`gh api repos/<r>`）精确值。
- **历史点**：
  1. **Wayback 月度快照**精确读数：CDX 查快照（>40 个均匀抽样）→ 读 `id="repo-stars-counter-star"` 的 title。本机常被墙，取不到返回 None（`WAYBACK=0` 可显式关闭）。
  2. **star-history.com SVG 重建**补中间点：`parse_ticks()` 反解手绘坐标轴（断言最低 y 刻度必为 0），`flatten_path()` 把 rough.js 贝塞尔曲线展平（12 步细分、椭圆弧终点直线近似），按 x 分桶取均值 → 每 `STEP_DAYS=2` 天采样，读数 ±~0.3k、舍入到 100。403/429 退避 `20×(k+1)` 秒重试 4 次。
  3. 合并：Wayback 点优先，±7 天窗口内的重建点丢掉；全曲线 `run_max` 强制**单调不减**；尾部接 `[today, 当前精确值]`。
- **对账**：重建尾点 vs 当前值差 > max(1000, 3%) 打 `WARN endpoint diff` —— 出现即回查 tick 反解。
- 页面脚注固定文案：当前值精确 / 历史 ≈（Wayback + star-history 重建）。历史点入库一律是重建/快照读数，不许手写"估计值"。

## Step 1 · 加一个框架（三处必须同步）

1. `tooling/gen_frames_data.py` `REPOS`：`"owner/repo": "ShortName"`。
2. `web/index.html` Tab 3 `ORDER`（~line 2196）：追加 `"owner/repo"`（**必须小写**）。颜色按 ORDER 固定槽位取 `COL[ci]`（前 14 色经 dataviz CVD 校验），增删库不串色；不在 ORDER 的（页面手动加）从名单尾 `manualCi` 往后取色。
3. `web/data/frames_meta.json` `meta[]`：补 `kind/hardware/origin/models/core_design`，**只认各仓 README 或官方 docs 明文**，出处文件写进 `evidence`；README 没写的字段填 `?`，不许编。`kind` 取 `engine/client/orchestrator/…`（见页面 `KIND` 表 ~line 2412）。

然后 `python3 -I tooling/gen_frames_data.py` 重生成 frames.json（本地要 `gh auth login` 或给 `GITHUB_TOKEN`；CI 用 `secrets.GITHUB_TOKEN`）。

## Step 2 · 更新（日常）

每日 CI（cron 30 3 * * * UTC = 北京 ~11:30，常延迟）自动重抓并 auto commit；`continue-on-error`，失败不阻塞其它步骤——"推理框架图没更新"先看 Actions 里这一步是否红了。手动重跑就是本地跑脚本后 commit frames.json。

## Step 3 · 页面机制（改显示前必读）

- **表格排序只动副本**：`repos.slice().sort(...)`——repos 本体不许重排（曲线 dots、图例 `vis[]`、`setHl` 全按下标绑定，重排会串色）。
- **手动上图**（页面右下角输入框）：`normRepo` 归一 → GitHub API 验证存在 → 拉 star-history SVG 现场重建 history → 追加系列标 `user:true`，画**虚线**（`stroke-dasharray 7 4`）；存 `localStorage['hangshi.framesUser']`，刷新自动重加。这是访客临时行为，**不落库**；要永久收录走 Step 1。
- 手动系列 API 限额：浏览器直连 api.github.com 60/小时/IP，403 时报"限额稍后再试"。
- 表格 hover 行 → 图上高亮（`setHl`）；`frames.json` 缺失时图例区直接提示先跑脚本。
- **Insights section**（`#finsight`，glorysdj 2026-12-15 要求加；Tab 3 IIFE `renderInsights()`）：8 张趋势卡（`INS_TRENDS`：正则打 `frames_meta.json` 明文栏——默认 blob=hardware+core_design，`src:'hw'/'cd'` 只数单栏，`fam:true` 数硬件栏点名 ≥3 平台族 `INS_FAMS`）+ 值得关注表（`g30()` 近30天涨星 top10，排除 `r.user` 手动系列，理由=core_design 明文第一句截断）。命中数页内实时算、每日 CI 刷新不腐；卡上例证 chip 必须同样命中该正则才渲染（离线选例时先验证命中）。改趋势结论=改 `INS_TRENDS` 的文案/正则/例证，不许引入 meta 之外的"记忆结论"。
- **小图门槛**：`makeChart(svgId, lo, hi, step, keep)` 第 5 参 = 区间外附加过滤，小图传 `smallKeep`；`INTEL_ARC` 集合（小写 repo）= 逐仓核对 GitHub description/topics/README 后人工圈定（Arc Pro/Battlemage/SYCL 引擎、OpenVINO/Intel 官方、Intel Core Ultra NPU；只提 "x86 / Intel Mac / intelligent" 不算）。新加 Arc 相关仓进 REPOS 时**记得同步进这个集合**；仓涨过 1k 自动进门槛外照画，不用摘。

## Step 4 · 验收

```
python3 -I tooling/gen_frames_data.py            # 每仓打印 pts 数/stars/created；注意 WARN
python3 -I - <<'EOF'  # frames_meta.json 覆盖所有 REPOS、字段无编造（evidence 有文件名）
```
本地预览 `cd web && python3 -m http.server 8021`；无头断言：三图系列数之和 = 图例 chip 数 = repos 数 −（被 <1k 门槛挡掉的小仓数，`smallKeep` 口径）、三图 `width` = 谱系图 `width`（动态等宽：1920 视口 1822，保底 1720）、右侧刻度列存在（`text.tick` 有 x>L+spanX 的镜像）、线尾 `flab` 的 bbox.x ≥ L+spanX+40（不压刻度列）、线尾 label `getBBox` 零溢出零重叠（图比视口宽会横向滚动，与谱系图同款，属预期）、图例过滤点击不报错（线数减少）、`#genline-frames` 有时间戳、console 无 error。参考脚本 `/tmp/chk_frames.py`。

## 已知坑

1. `ORDER` 忘小写 → 该库颜色漂到手动槽位；`REPOS` 加了没加 `ORDER` 同理。两处成对改。
2. Wayback 在本机（大陆网络）经常拿不到 → 全靠 star-history 重建（历史点全 ≈），不算 bug；CI 容器里能拿到，历史精度会更高。
3. star-history 对新建库/极小库可能只给 1 个 x 刻度 → `parse_ticks` 有回退锚点（右缘 px=700=today），彻底无刻度则 created→today 线性；刻度轴退化（t1==t2 / px1==px2，如单刻度正压在右锚上）也会退回线性锚点（2026-12-15 补，gpustack/shimmy/xllm 曾因这被 SKIP）；重建真失败该仓才 `SKIP` 打 stderr，页面少一条线。
4. 表格四栏 `?` 不是 bug，是"README 未明文"的诚实标注；想消掉去读该仓 README/docs 补 evidence。
5. `history` 里日期升序、首点恒 `[created, 0]`、末点恒 `[today, 精确]`——页面几何假设如此，改格式两边都要动。
7. **`gh` 不在 PATH → 全员 SKIP 且 frames.json 被写成 `repos:[]`、退出码仍是 0**（2026-12-12 本地踩坑：SKIP 行打 `No such file or directory: 'gh'`）。脚本已加 `gh_bin()` 兜底（退到 `~/glorysdj/bin/gh`，同 gen_frame_analysis）。手动重跑后 commit 前必查 `repos` 条数 ≈ REPOS 数；写坏了 `git checkout -- web/data/frames.json` 恢复。：Tab 1 / Tab 3 各自 `setSeg()`，同一公式 `segT=max(200,(hangshiAvail()−L−R)/7)`，探针 `hangshiAvail()` 声明在第一个 `<script>` 顶部共用。唯一要守的不变量：**两 tab 保底总宽相同（现 1720）**——两边 L+R 不同（Tab1 200 / Tab3 320），正常态 W=容器宽自动相等，保底态靠同一个 `max(1720, avail)` 下限相等。框架图右侧纵坐标列保留（glorysdj 2026-12-12："框架图保留此修改，谱系图放弃"）。历史教训（固定常数年代）：180 → 谱系图改 323.433 时框架图一度落后 1462 宽。
8. **`yr0` 必须钳在 ≥2023**（2026-12-15 踩坑）：x 轴按"2023–25 按年 + 2026 按季度 = 7 段"布局；REPOS 里出现 2019–2022 建库的（OpenNMT/CTranslate2/textgen 等）时，动态 `yr0=min(最早建库年)` 会把段数撑到 11 → `spanX=11×seg` 而等宽公式按 7 段算，三图变 2520、谱系图仍 1720，六图同宽当场破。已改成 `Math.max(2023, …)` 钳住 + `clipPath`（`svgId+'-clip'` 矩形 = 绘图区）裁掉 2023 前的曲线段。加老仓库进 REPOS 不用再动这里。

## 提交规范

中文 commit message，**不加任何 Claude 署名**；frames.json / frames_meta.json 与脚本改动同一 commit；push 失败别反复重试，本地攒 commit。
