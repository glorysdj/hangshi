#!/usr/bin/env bash
# 本机快速版更新链 —— 与 .github/workflows/update-models.yml 同模式同步：
#   模式链（lineage/frames/agents）与 workflow 步骤一一对应，gen_home_data 恒为收尾。
#   改 workflow 链时这里同步改。
#
# usage: tooling/update.sh home|lineage|frames|agents|all [--no-push]
#   --no-push  只本地 commit，不 push（默认 push 到当前分支）
#
# 注意：
#   - 本机 frames/agents 需要 gh 已认证 + 代理直连国外源（gen_frame_analysis 走 gh api；
#     star-history 偶发 403 时可 AGENTS_RESUME=1 / FRAMES_RESUME=1 再跑一遍补漏）。
#   - 严禁 git add -A：主仓有大量未追踪的点开头 junk 目录，只按模式逐文件 add，
#     categories/ 用 exclude pathspec 跳过点开头目录及其内容。
#   - python3 -I（隔离模式）会忽略 PYTHONUNBUFFERED，故加 -u 才有实时进度。
set -euo pipefail

MODE="${1:-}"
PUSH=1
shift || true
[[ "${1:-}" == "--no-push" ]] && PUSH=0

case "$MODE" in
  home|lineage|frames|agents|all) ;;
  *)
    echo "usage: tooling/update.sh home|lineage|frames|agents|all [--no-push]" >&2
    exit 2
    ;;
esac

cd "$(git rev-parse --show-toplevel)"

step() {
  echo "==> python3 -I -u tooling/$*"
  python3 -I -u "tooling/$*"
}
step_tolerant() {  # 对应 workflow 里 continue-on-error: true 的步骤
  step "$@" || echo "!! tooling/$* 失败，继续（同 workflow continue-on-error）" >&2
}

case "$MODE" in
  home) ;;  # home 模式只跑收尾 gen_home_data
  lineage|all)
    step discover_new.py --apply
    step scrape_gallery.py
    step update_configs.py
    step fill_dates.py
    step fill_stats.py
    step gen_models_md.py
    step gen_web_data.py
    step_tolerant fetch_perf.py
    ;;
esac

case "$MODE" in
  frames|all)
    step_tolerant gen_frames_data.py
    step_tolerant gen_frame_analysis.py
    ;;
esac

case "$MODE" in
  agents|all)
    step_tolerant gen_agent_data.py
    ;;
esac

# 收尾：所有模式都重生成 home.json（与 workflow 一致）
step gen_home_data.py

add_categories() {
  # 只 add categories/ 里管线产物，排除任何点开头 junk 目录及其内容
  git add -- categories/ \
    ':(exclude)categories/.*' \
    ':(exclude)categories/.*/**' \
    ':(exclude)categories/**/.*' \
    ':(exclude)categories/**/.*/**'
}

case "$MODE" in
  home)
    git add -- web/data/home.json
    ;;
  lineage)
    add_categories
    git add -- web/data/models.json web/data/meta.json web/data/perf.json MODELS.md web/data/home.json
    ;;
  frames)
    git add -- web/data/frames.json web/data/frames_meta.json web/data/frame_analysis.json web/data/home.json
    ;;
  agents)
    # agent_meta.json 是人工维护、无脚本产出 → 不 add
    git add -- web/data/agents.json web/data/home.json
    ;;
  all)
    add_categories
    git add -- web/data/models.json web/data/meta.json web/data/perf.json MODELS.md \
      web/data/frames.json web/data/frames_meta.json web/data/frame_analysis.json \
      web/data/agents.json web/data/home.json
    ;;
esac

if git diff --cached --quiet; then
  echo "no changes（无产物变化），不 commit 不 push"
  exit 0
fi

git commit -m "auto: update.sh $MODE refresh"
if [[ "$PUSH" == 1 ]]; then
  git push
else
  echo "(--no-push：只本地 commit，未 push)"
fi
