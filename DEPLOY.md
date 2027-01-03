# 部署面（改这个仓库前必读）

本站有 **2 个部署面**。两个都验证过才算上线；只上了 GitHub 而本地还是旧的，算没做完。

| # | 部署面 | 地址 | 内容来源 | 怎么更新 |
|---|--------|------|----------|----------|
| 1 | GitHub Pages | <https://glorysdj.github.io/hangshi/> | 分支 `main`，CI 构建 `web/` | 合并/推 `main` 后 `.github/workflows/pages.yml` 自动跑（`push: main`，以及 `update-models` / `update-hot` 的 `workflow_run`） |
| 2 | 本地预览 | `http://10.239.61.5:8021/`（同机用 `127.0.0.1:8021`） | **工作树本身**，docroot = `web/` | `~/glorysdj/bin/hangshi-refresh-local.sh`（只在无本地改动、无领先时 `merge --ff-only`，随后 curl 探活）；systemd user timer `hangshi-refresh-local.timer` 每 10 分钟兜一次 |

本地服务本体是 systemd user unit **`hangshi-preview.service`**（`python3 -m http.server 8021 --bind 0.0.0.0`，已 enable，开机自起），**不需要重启服务**——docroot 就是工作树，把工作树 ff 到 `origin/main` 即完成更新。

## 验收（每次合并 / 推 main / 改数据后立刻做，汇报时逐面列数字）

```bash
# 面 1：CI 结果 + 线上数据
~/glorysdj/bin/gh run list --repo glorysdj/hangshi --workflow pages --limit 1 \
  --json headSha,status,conclusion
curl -s https://glorysdj.github.io/hangshi/data/agents.json | python3 -c "import json,sys;d=json.load(sys.stdin);print('Pages:',len(d['repos']),d['generated'])"

# 面 2：本地 8021
~/glorysdj/bin/hangshi-refresh-local.sh
curl -s http://127.0.0.1:8021/data/agents.json | python3 -c "import json,sys;d=json.load(sys.stdin);print('8021:',len(d['repos']),d['generated'])"
```

两面读同一个数据文件时，**条数与 `generated` 必须一致**，才算真的更新完。

## 数据文件规矩

- `web/data/*.json` 一律由 `tooling/gen_*.py` 生成（agents 用 `gen_agent_data.py`，首页用 `gen_home_data.py`，热点 `gen_hot_data.py`，雷达 `scan.py` 在 bot 侧），**不要手改 JSON**。
- 新增/改名一个仓要同时动四处：`tooling/gen_agent_data.py` 的 `REPOS`、`web/data/agents.json`（脚本重生成，改名要就地迁移条目以保 history/trend）、`web/js/agents.js` 的 `ORDER`、`web/data/agent_meta.json`。
