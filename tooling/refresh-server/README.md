# refresh-server —— 本机「⚡ 拉取新数据」后端

Pages 上的 ⚡ 按钮走 Cloudflare Worker→GitHub Actions（见 ../refresh-worker/）。
本服务提供**本机**替代：脚本链在本机跑、数据立刻可见，不走 GitHub、不 commit。

## 启动 / 停止

```sh
# 启动（默认 127.0.0.1:8021，静态托管 web/ + 刷新端点）
python3 tooling/refresh-server/server.py

# 后台启动示例
mkdir -p tooling/refresh-server/logs
nohup python3 tooling/refresh-server/server.py \
  >> tooling/refresh-server/logs/server.log 2>&1 &

# 停止：kill 对应 pid（或 pkill -f refresh-server/server.py）
```

浏览器打开 <http://127.0.0.1:8021/> ——页面探测到 `/local/status` 后自动进入本地模式，
各 tab 的「更新」直接触发本机脚本，跑完只刷新本模块。
**Pages 页面也自动连本机**：前端按 同源 → `127.0.0.1/localhost` 的 `8090`、`8021` 顺序探测
（服务端对 `/local/*` 开 CORS + Private-Network 预检放行；浏览器视 127.0.0.1 为可信源，
https 页可 fetch），所以在线上页开着、本机服务起好时，点「更新」同样走本机链。
全都探测不到（本机没起服务）才回退 Worker 方案，两边零配置。

## 模块 → 脚本链（与 update-models.yml 对齐）

| module | 链 |
|--------|----|
| charts（谱系图） | discover_new --apply（发现新模型：盯 30 个 org 在 HF+ModelScope 的新发布，过关的自动写进 manifest）→ scrape_gallery → update_configs → fill_dates → fill_stats → gen_models_md → gen_web_data → fetch_perf(容错) |
| frames（推理框架图） | gen_frames_data（需 `GITHUB_TOKEN`；内含 GitHub Trending 存档抓取，`TREND=0` 可关、`TREND_DAYS` 调窗口，失败自动跳过 trend 字段） |
| agents（Agent 框架图） | gen_agent_data（需 `GITHUB_TOKEN`） |
| ana（框架分析） | gen_frame_analysis（需 `GITHUB_TOKEN`） |

## 端点

- `GET /local/status` → `{status: idle|running|completed|failed, module, current, total, steps:[{script,label,state}], errors, log}`
  （steps.state: pending|running|done|failed；steps.label 为中文步骤名（发现新模型/抓取画廊/热度统计…），
  前端按钮按步显示「更新中 N/8·中文步骤名」并推进进度条）
- `POST /local/refresh {"module":"charts"}` → 启动作业；已在跑返回 `already:true`
- 作业日志：`tooling/refresh-server/logs/refresh-*.log`

## 注意

- 数据文件只重新生成，不 git commit/push；是否提交由 glorysdj 决定。
- 作业一次只跑一个（running 时再触发返回 already）。
- 需要网络（HF/GitHub，走 ~/.bashrc 的代理）。可选 `REFRESH_KEY` 环境变量：设置后
  dispatch 必须带一致 key（前端自动带 `window.__RF_KEY`）。默认绑 `0.0.0.0:8021`
  （同网段设备开 `http://<本机IP>:8021/` 即可；暴露面大建议配 key，`--host 127.0.0.1` 可收回本机）。
- charts 链实测约 2–15 分钟（视 HF 限流）；HF 429 属单模型级容错，与 CI 相同。
