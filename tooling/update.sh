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
#   - gen_frames/gen_agent 默认【增量】（复用旧 history、只补尾点，trend 只拉新日、并发 6）；
#     想全量重拉用 FRAMES_FULL=1 / AGENTS_FULL=1（对应 workflow 里周日兜底那条）。
#   - trending_candidates.py 是发现步：只往 stdout 列「Trending 未入库候选」，不自动
#     入库；基线快照 tooling/trending_seen.json 每次跑会更新、随链提交。
#   - 严禁 git add -A：主仓 categories/text-gen/models/<org>/<model>/ 下有大量未追踪
#     junk 目录（与管线新建的合法新模型目录无法按路径区分），只按模式逐文件 add；
#     categories/ 只 add 已追踪文件的更新（git -u），新模型目录人工过目后手动 add。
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

# 发现步（同 workflow：frames/agents/all 模式跑）：只列候选进 stdout，不自动入库
case "$MODE" in
  frames|agents|all)
    step_tolerant trending_candidates.py
    ;;
esac

# 收尾：所有模式都重生成 home.json（与 workflow 一致）
step gen_home_data.py
# 收尾：更新汇报（工作区新数据 vs HEAD 旧数据 → updatelog.json 追加一条；所有模式恒跑，
# UPDATE_MODE 前缀传环境；容错同 workflow continue-on-error——汇报失败不炸链）
UPDATE_MODE="$MODE" step_tolerant gen_update_log.py

add_categories() {
  # 只 add categories/ 里【已追踪】文件的更新（manifest/config/evidence 改动）。
  # 绝不自动 add 未追踪新目录：主仓有 25 个 junk 未追踪模型目录
  # （categories/text-gen/models/<org>/<model>/），与 discover_new --apply 新建的
  # 合法目录同形、无法按路径区分（12-31 Ice Bear 修：原 exclude 只挡点开头目录，
  # 挡不住这批）。新模型入库按 README 口径人工过目：核对后 git add 具体目录。
  git add -u -- categories/
  if git ls-files --others --exclude-standard --error-unmatch -- categories/ >/dev/null 2>&1; then
    echo "!! categories/ 有未追踪新文件未入库（junk 或新模型，人工过目后 git add 具体路径）：" >&2
    git ls-files --others --exclude-standard -- categories/ | head -10 | sed 's/^/   /' >&2
  fi
}

case "$MODE" in
  home)
    git add -- web/data/home.json web/data/updatelog.json
    ;;
  lineage)
    add_categories
    git add -- web/data/models.json web/data/meta.json web/data/perf.json MODELS.md web/data/home.json web/data/updatelog.json
    ;;
  frames)
    git add -- web/data/frames.json web/data/frames_meta.json web/data/frame_analysis.json web/data/home.json web/data/updatelog.json tooling/trending_seen.json
    ;;
  agents)
    # agent_meta.json 是人工维护、无脚本产出 → 不 add
    git add -- web/data/agents.json web/data/home.json web/data/updatelog.json tooling/trending_seen.json
    ;;
  all)
    add_categories
    git add -- web/data/models.json web/data/meta.json web/data/perf.json MODELS.md \
      web/data/frames.json web/data/frames_meta.json web/data/frame_analysis.json \
      web/data/agents.json web/data/home.json web/data/updatelog.json tooling/trending_seen.json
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
