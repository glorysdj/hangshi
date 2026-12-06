# Excalidraw Diagram Skill

A coding agent skill that generates beautiful and practical Excalidraw diagrams from natural language descriptions. Not just boxes-and-arrows - diagrams that **argue visually**.

Compatible with any coding agent that supports skills. For agents that read from `.claude/skills/` (like [Claude Code](https://docs.anthropic.com/en/docs/claude-code) and [OpenCode](https://github.com/nicepkg/OpenCode)), just drop it in and go.

## What Makes This Different

- **Diagrams that argue, not display.** Every shape/group of shapes mirrors the concept it represents — fan-outs for one-to-many, timelines for sequences, convergence for aggregation. No uniform card grids.
- **Evidence artifacts.** As an example, technical diagrams include real code snippets and actual JSON payloads.
- **Built-in visual validation.** A Playwright-based render pipeline lets the agent see its own output, catch layout issues (overlapping text, misaligned arrows, unbalanced spacing), and fix them in a loop before delivering.
- **Brand-customizable.** All colors and brand styles live in a single file (`references/color-palette.md`). Swap it out and every diagram follows your palette.

## Installation

Clone or download this repo, then copy it into your project's `.claude/skills/` directory:

```bash
git clone https://github.com/coleam00/excalidraw-diagram-skill.git
cp -r excalidraw-diagram-skill .claude/skills/excalidraw-diagram
```

## Setup

The skill includes a render pipeline that lets the agent visually validate its diagrams. There are two ways to set it up:

**Option A: Ask your coding agent (easiest)**

Just tell your agent: *"Set up the Excalidraw diagram skill renderer by following the instructions in SKILL.md."* It will run the commands for you.

**Option B: Manual**

```bash
cd .claude/skills/excalidraw-diagram/references
uv sync
uv run playwright install chromium
```

## 国内网络 · 离线渲染栈（本 repo 已配好）

上游模板从 esm.sh 加载 Excalidraw，国内极慢/超时。本 repo 的副本已改为离线方案：

- `references/esm_local/` — jsdelivr `/+esm` 依赖图本地缓存（106 个文件，~1.8M），`render_template.html` 从本地 import，渲染不碰外网。**生成物，不入库**：新环境跑 `uv run python mirror_esm.py` 生成（可断点续传；用前 `curl` 短超时探活，jsdelivr 失效就换源）。
- `render_excalidraw.py` — 用 localhost http 服务模板目录渲染（扩展名为空的 `+esm` 文件强制 `text/javascript` MIME；file:// 会被 ES module 策略拒绝）。

新环境 Setup（Option B）后加一步 `cd references && uv run python mirror_esm.py`，之后渲染即离线工作。

## Usage

Ask your coding agent to create a diagram:

> "Create an Excalidraw diagram showing how the AG-UI protocol streams events from an AI agent to a frontend UI"

The skill handles the rest — concept mapping, layout, JSON generation, rendering, and visual validation.

## Customize Colors

Edit `references/color-palette.md` to match your brand. Everything else in the skill is universal design methodology.

## File Structure

```
excalidraw-diagram/
  SKILL.md                          # Design methodology + workflow
  references/
    color-palette.md                # Brand colors (edit this to customize)
    element-templates.md            # JSON templates for each element type
    json-schema.md                  # Excalidraw JSON format reference
    render_excalidraw.py            # Render .excalidraw to PNG（本地已改：localhost http + 本地模块）
    render_template.html            # Browser template for rendering（import 指向 esm_local）
    mirror_esm.py                   # 国内离线：拉 jsdelivr /+esm 依赖图生成 esm_local/
    esm_local/                      # （本地生成，不入库）离线渲染依赖缓存
    pyproject.toml                  # Python dependencies (playwright)；uv.lock 由 uv 生成，不入库
```
