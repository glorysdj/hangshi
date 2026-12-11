---
name: frames-chart
description: 行什「框架图」tab（Tab 3，开源推理框架 GitHub stars × 时间双图）的创建与更新——gen_frames_data.py 双源数据（GitHub API + Wayback + star-history 重建）、加框架的三处同步、颜色槽/表格/手动上图规则、验收与坑。Use when 新增/更新框架图里的框架或 stars 数据、修框架图显示问题、回答"框架图多久没更新/颜色怎么对不上"。
---

# 行什 · 框架图（frames-chart）

Tab 3 = GitHub stars × 时间折线，拆两张 SVG（**≥10k ⭐ 每 20k 一档 / <10k ⭐ 每 1k 一档**，一档高 `HB=58`）。x 轴与谱系图共用坐标结构（2023–25 按年、2026 按季度），**`segT=segQ=323.433` 与谱系图同比例、总宽 2464.03 与谱系图一致**（Tab 3 `L=50 + 7×seg + R=150`，Tab 1 是 `170+spanT+30`，两边 L+R 都是 200，见已知坑 6），图例点击过滤、线尾直接标注（`R=150` 留给"名字+当前 ⭐"）、表格视图带四栏元数据。页面代码：`web/index.html` Tab 3 IIFE（`~line 2164`）。

## 数据管线

```
tooling/gen_frames_data.py（REPOS 名单 + gh api + star-history + Wayback）
        ▼
web/data/frames.json      {generated, by, source, repos:[{repo,short,url,stars,created,history:[[date,stars],…]·}]}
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

每日 CI（cron 30 3 * * * UTC = 北京 ~11:30，常延迟）自动重抓并 auto commit；`continue-on-error`，失败不阻塞其它步骤——"框架图没更新"先看 Actions 里这一步是否红了。手动重跑就是本地跑脚本后 commit frames.json。

## Step 3 · 页面机制（改显示前必读）

- **表格排序只动副本**：`repos.slice().sort(...)`——repos 本体不许重排（曲线 dots、图例 `vis[]`、`setHl` 全按下标绑定，重排会串色）。
- **手动上图**（页面右下角输入框）：`normRepo` 归一 → GitHub API 验证存在 → 拉 star-history SVG 现场重建 history → 追加系列标 `user:true`，画**虚线**（`stroke-dasharray 7 4`）；存 `localStorage['hangshi.framesUser']`，刷新自动重加。这是访客临时行为，**不落库**；要永久收录走 Step 1。
- 手动系列 API 限额：浏览器直连 api.github.com 60/小时/IP，403 时报"限额稍后再试"。
- 表格 hover 行 → 图上高亮（`setHl`）；`frames.json` 缺失时图例区直接提示先跑脚本。

## Step 4 · 验收

```
python3 -I tooling/gen_frames_data.py            # 每仓打印 pts 数/stars/created；注意 WARN
python3 -I - <<'EOF'  # frames_meta.json 覆盖所有 REPOS、字段无编造（evidence 有文件名）
```
本地预览 `cd web && python3 -m http.server 8021`；无头断言：两图系列数 = repos 数、两图 `width` = 谱系图 `width`（现 2464.03）、线尾 label `getBBox` 零溢出零重叠（图比视口宽会横向滚动，与谱系图同款，属预期）、图例过滤点击不报错（线数减少）、`#genline-frames` 有时间戳、console 无 error。参考脚本 `/tmp/chk_frames.py`。

## 已知坑

1. `ORDER` 忘小写 → 该库颜色漂到手动槽位；`REPOS` 加了没加 `ORDER` 同理。两处成对改。
2. Wayback 在本机（大陆网络）经常拿不到 → 全靠 star-history 重建（历史点全 ≈），不算 bug；CI 容器里能拿到，历史精度会更高。
3. star-history 对新建库/极小库可能只给 1 个 x 刻度 → `parse_ticks` 有回退锚点（右缘 px=700=today），彻底无刻度则 created→today 线性；重建失败该仓会 `SKIP` 打 stderr，页面少一条线。
4. 表格四栏 `?` 不是 bug，是"README 未明文"的诚实标注；想消掉去读该仓 README/docs 补 evidence。
5. `history` 里日期升序、首点恒 `[created, 0]`、末点恒 `[today, 精确]`——页面几何假设如此，改格式两边都要动。
6. **宽度两处声明**：谱系图 seg/segT 在 Tab 1（`~line 424`），框架图 segT/segQ 在 Tab 3（`~line 2320`），互不引用。glorysdj 2026-12-12 定两表同宽：7×seg + (L+R=200) 两边必须相等——改谱系图宽度就把 Tab 3 一起改（历史：180 → 2026-12-12 谱系图改 323.433 时框架图一度落后 1462 宽）。

## 提交规范

中文 commit message，**不加任何 Claude 署名**；frames.json / frames_meta.json 与脚本改动同一 commit；push 失败别反复重试，本地攒 commit。
