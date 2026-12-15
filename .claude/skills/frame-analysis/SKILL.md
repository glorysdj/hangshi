---
name: frame-analysis
description: 行什「框架分析」tab（Tab 4，对指定开源框架逐个分析 roadmap / RFC 讨论 / release 时间 / release feature / 热门技术讨论）的创建与更新——gen_frame_analysis.py 抓 GitHub API 填 auto 三块、人工整理 roadmap/features、加框架流程、验收与坑。Use when glorysdj 指定新框架要加入框架分析、刷新某框架的 release/RFC/热门讨论、整理 roadmap 或 feature 分析、修该 tab 显示问题。
---

# 行什 · 框架分析（frame-analysis）

Tab 4 = 对 glorysdj 指定的框架逐个做五块分析，**框架一个一个加**（glorysdj 指定才入库，不自动扩）。页面代码：`web/index.html` 末尾 `Tab 4 · 框架分析` IIFE；数据：`web/data/frame_analysis.json`。

## 五块与口径（红线：只信明文，未明文标 `?`）

| 块 | 来源 | 谁填 |
|---|---|---|
| ① roadmap | 仓库 ROADMAP.md / 官方 blog / roadmap issue，明文原意 | **人工** |
| ② RFC 讨论 | GitHub search：`label:rfc` ∪ 标题含 RFC，按互动排序 | 脚本 auto（summary 只是正文截断，人工可覆写精炼） |
| ③ release 时间 | GitHub releases API，最近 30 个 published；间隔页面按日期算 | 脚本 auto（`cadence` 人工过目后写，如 `~monthly`） |
| ④ release feature | 各 release notes 归纳 highlights | **人工** |
| ⑤ 热门技术讨论 | GitHub search：issue 按 reactions、PR 按 interactions，合并按 👍+💬 降序 top 12 | 脚本 auto（`topic` 人工归纳主题，默认 `?`） |

每个块的 `evidence` 记出处与抓取日期。roadmap/features 没整理时页面显示 `?（未整理）`，不算 bug。

## roadmap.stats（五季热力图，人工）

`roadmap.stats = {axis, quarters[], matrix[{theme,cells[]}], note}`：行=SIG 主题（issue 内 `###` 分区归并）、列=最近 5 个季度、格=`{total,done,planned,dropped}`；某季没设该主题 → cell `null`（页面画 `—`）；季度总纲未发布 → `quarters` 该项 `null`（页面画整列虚线「未发布 · 待更新」，如 vLLM 2027 Q1，开了 issue 再补）。口径：只数总纲 issue 顶层 `- [ ]` 条目（嵌套子条目不计），`[x]`=done、划线 `~~x~~`=dropped。vLLM 四季总纲：#32455(Q1)/#39749(Q2)/#48168(Q3)/#61024(Q4)。页面渲染函数 `roadmapChart()`（index.html Tab 4），色阶变量 `--rm1..--rm5` 浅/暗各一套，格内文字对比已核（浅 s1–4 深墨/s5 白墨；暗 s1–3 浅墨/s4–5 深墨）。刷新 stats：重抓四 issue 正文 → 解析顶层 checkbox → 只更新 stats 与 evidence，items 精选列表不动。

## 加一个框架（glorysdj 指定后）

1. `python3 -I tooling/gen_frame_analysis.py <owner/repo>` → 建条目 + 填 auto 三块（脚本**只覆盖 releases/rfc/hot**，人工字段不动）。
2. 人工整理入库（直接编辑 JSON）：
   - `roadmap`：找该仓 ROADMAP.md / roadmap issue / 官方 blog，条目 `time/title/status/url`，status ∈ done|doing|planned|?；`evidence` 写明出处。
   - `releases.cadence`：看相邻 release 间隔写 `~monthly` 这类结论。
   - `features`：挑最近几个大版本，从 release notes 摘 highlights（每条一句话说清是什么）。
   - `hot.items[].topic`：给热门条目归纳一个主题词。
3. 验收：`cd web && python3 -m http.server 8021` 开 `#analysis`，五块都渲染、链接可点、`?` 显式可见。

## CI

`.github/workflows/update-models.yml` 每日跑无参 `gen_frame_analysis.py`：只刷已入库框架的 auto 三块（无框架时空跑退出，不报错）。人工字段永不被 CI 覆盖。

## 已知坑

1. **脚本只碰 auto 三块**：给 roadmap/features 加新键结构前先想清楚——CI 重跑会把手改过的 releases/rfc/hot items 覆盖回机器值，人工精炼只放 roadmap/features/cadence/topic/summary。
2. `gh` 不在 PATH 时脚本自动退回 `~/glorysdj/bin/gh`（`gh_bin()`）。
3. search API 单查失败只 warn 跳过该源（`[skip]`），已有数据保留——某块突然变空先查 rate limit。
4. 页面 genline 超 30h 没刷标 `late`；`generated` 是带时区 ISO（脚本写 `datetime.now(timezone.utc).isoformat()`）。
5. 测试脚本别写进仓库数据：`FRAME_ANALYSIS_OUT=/tmp/x.json python3 -I tooling/gen_frame_analysis.py <repo>`。
6. **预览看不到新改动先想浏览器缓存**：`python -m http.server` 不带 Cache-Control，浏览器启发式缓存会一直吐旧 index.html（服务端 curl 验证字节是新的也没用）。预览用带 no-store 头的 handler 起服务（`SimpleHTTPRequestHandler.end_headers` 加 `Cache-Control: no-store`），验收时若没有先强刷。**必须用 `ThreadingHTTPServer`**（2026-12-12 实测：默认 `http.server` 单线程，Chrome 每域 6 条 keep-alive 连接，首条不关后面全排队——表现为"打开后图显示特别慢"，`load` 事件 30s 不触发、连 curl 根路径都超时；换 ThreadingHTTPServer 后 load 45ms、fetch 全 2ms）。
