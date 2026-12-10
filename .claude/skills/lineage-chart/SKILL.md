---
name: lineage-chart
description: 行什「谱系图」tab（Tab 1，时间谱/尺寸谱/性能谱三张图）的创建与更新——manifest 入库、尺寸口径、家族与配色注册、高亮/chip 规则、每日 CI、验收与已知坑。Use when 新增/更新谱系图里的模型或家族、修谱系图显示问题、回答"谱系图为什么没有/淡了/颜色不统一 XX"。
---

# 行什 · 谱系图（lineage-chart）

Tab 1 = 三张 SVG 图（`web/index.html` Tab 1，IIFE 从 `~line 316` 起）：**时间谱系**（x=发布日期，圆面积∝总参数）、**尺寸谱**（x=总参数）、**性能谱**（y=Elo，带 95% CI 竖线）。
铁律：**页面不手写谱系数据**。唯一数据源是各 category 的 manifest，页面只 `fetch('data/models.json')`。模型图 tab（Tab 2）是手写 JS，两边都要动才算一个模型入完库（见 model-page skill）。

## 数据管线（一图）

```
categories/<cat>/data/manifest.json          ← 人工/CI 维护，唯一入口
  + categories/<cat>/models/<family>/<key>/{config.json,architecture.webp,source.md}
        │  python3 -I tooling/gen_web_data.py
        ▼
web/data/models.json  + web/data/meta.json   ← 重生成物，别手改
web/data/perf.json     ← tooling/fetch_perf.py（llm-stats Elo，CI 每日）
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
3. 重生成：`python3 -I tooling/gen_web_data.py` → 看输出 `wrote N rows; 0 without size`。**"without size" 必须为 0**，否则该模型不进三张图。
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
- 排除非 LLM：encoder/图像/音乐等不进 text-gen（例 LingSante-Pulse-1.0 输入是 [C,T]，不入库）。

## Step 4 · 加一个家族要同时改四处

1. `tooling/families.py` `FAMILIES` 子串表（scrape 自动归类用，漏了会进 `misc`）。
2. `tooling/gen_web_data.py` `FAM_NAME`（谱系图前缀/tooltip 家族名）。
3. `web/index.html` `TOP`（~line 396）：主力家族钉独立行；不加就挤进 "Other" 共享带、label 带 `Family/` 前缀。
4. `web/logos/` 放 logo + `brands.json` 写品牌色（`fetch_logos.py`/`sample_colors.py`）。`colorOf` 缺色会退回生成色。

## Step 5 · 三套颜色 + 淡显（"颜色不统一"类问题的答案都在这）

`fillFor(fam, chart)`：
- **时间谱** = 家族品牌色（brands.json）。
- **尺寸谱** = 家族按色相排序后映射进冷色窗 `TINT.size=[168,262]`，S/L 夹紧 [34,80]/[41,64]。
- **性能谱** = 暖色窗 `TINT.score=[10,58]`。同一家族跨图颜色不同是**设计**，不是 bug。
- **config 缺失**（官方发布但权重未放，如 MiniMax M4）：`hasConfig false` → **不降透明度**（会让同家族颜色跳变），改在两个画图处（drawAxis / drawScore）加虚线描边 `stroke=var(--text-secondary), width 1.4, dasharray 2.6 2.2`；图例同款（虚线圈 swatch）。排查"某家族颜色不统一"先数 `circle[stroke-dasharray]` 对不对。

## Step 6 · 高亮 / chip / 淡显规则（index.html ~503-545, 404-409）

- 高亮 `hl`：date 模式取家族"最新一代"（最新日期 −45 天窗口内、≤6 个）；pop 模式取热度 `pop=downloads30d||likes*1000` 前 3。共同硬门槛 **`CUTOFF` = 发布 ≤90 天**——三个月前的模型一律不高亮、不画高亮环。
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
无头验收用 excalidraw skill 现成的 playwright 环境：`cd .claude/skills/excalidraw-diagram/references && uv run python -I /tmp/chk.py`（chromium 已装）。断言清单：① `#meta` 模型数 ② `circle[stroke-dasharray]` 计数 = models.json 里 `hasConfig:false` 数 ×（2 或 3，看有无 Elo）③ hover 透明 hit 圈（`circle[fill="transparent"]`，先 `scroll_into_view_if_needed()` 再 `mouse.move`）→ `#tip` display:block 且 `#tip img.naturalWidth>0`（figure:null 的模型没 img 属正常）④ `#genline/#genline-fwd/#genline-frames` 三行有时间戳 ⑤ console errors 空。**性能谱没有新模型是正常**——perf.json 没有它的 Elo 就自动缺席，别当 bug 修。

## 已知坑（2026-12 盘点）

1. **tooltip 架构图**：src 是 `categories/${r.figure}`（相对站点根，勿写 `../`）。`pages.yml` 部署前有一步 "Ship architecture figures"：`find categories -name architecture.webp -exec cp --parents {} web/ \;`（~18MB/105 张进 artifact）。本地预览要先跑 `python3 -I tooling/sync_figures.py`（产物 `web/categories/` 已 gitignore，别提交）。
2. **org 名盲区**：见 Step 3，MiniMaxAI / inclusionAI 两案。
3. Raschka 图库对新模型收录滞后；模型卡里的图常挂内网 CDN（`intranetproxy.alipay.com` → 不可达），`figure:null` 就行。
4. "谱系图没发现新模型"三连问排查顺序：① 在 manifest/models.json 吗 ② `totalB` 有值吗 ③ 性能谱的话 perf.json 有 Elo 吗；都过了还"看不见"多半是 90 天高亮门槛让它没标注、没光环。
5. "某家族颜色不统一"：2026-12-10 已修——config 缺失改用虚线描边（Step 5），家族色不再跳；若又见淡圈，是回退了这个改动。跨图色系不同仍是设计（Step 5）。
6. CI 自动 commit 会抢 push：提交前 `git fetch && git rebase origin/main`。push 失败别反复重试，本地攒 commit 网络稳了一次推。

## 提交规范

中文 commit message（照 repo 历史风格），**不加任何 Claude 署名**；数据重生成物（models.json/meta.json）与 source 改动同一 commit。
