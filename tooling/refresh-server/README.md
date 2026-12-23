# refresh-server —— 本机「⚡ 拉取新数据」后端

Pages 上的 ⚡ 按钮走 Cloudflare Worker→GitHub Actions（见 ../refresh-worker/）。
本服务提供**本机**替代：脚本链在本机跑、数据立刻可见，不走 GitHub、不 commit。

## 启动 / 停止

```sh
# 启动（默认 127.0.0.1:8090，静态托管 web/ + 刷新端点）
python3 tooling/refresh-server/server.py

# 后台启动示例
mkdir -p tooling/refresh-server/logs
nohup python3 tooling/refresh-server/server.py --port 8090 \
  >> tooling/refresh-server/logs/server.log 2>&1 &

# 停止：kill 对应 pid（或 pkill -f refresh-server/server.py）
```

浏览器打开 <http://127.0.0.1:8090/> ——页面探测到 `/local/status` 后自动进入本地模式，
各 tab 的「⚡ 拉取新数据」直接触发本机脚本，跑完只刷新本模块。
线上 Pages 探测不到该端点，自动回退 Worker 方案，两边零配置。

## 模块 → 脚本链（与 update-models.yml 对齐）

| module | 链 |
|--------|----|
| charts（谱系图） | scrape_gallery → update_configs → fill_dates → fill_stats → gen_models_md → gen_web_data → fetch_perf(容错) |
| frames（推理框架图） | gen_frames_data（需 `GITHUB_TOKEN` 环境变量） |
| agents（Agent 框架图） | gen_agent_data（需 `GITHUB_TOKEN`） |
| ana（框架分析） | gen_frame_analysis（需 `GITHUB_TOKEN`） |

## 端点

- `GET /local/status` → `{status: idle|running|completed|failed, module, current, total, steps:[{script,label,state}], errors, log}`
  （steps.state: pending|running|done|failed；steps.label 为中文步骤名（抓取画廊/补热度统计…），
  前端按钮按步显示「更新中 N/7·中文步骤名」并推进进度条）
- `POST /local/refresh {"module":"charts"}` → 启动作业；已在跑返回 `already:true`
- 作业日志：`tooling/refresh-server/logs/refresh-*.log`

## 注意

- 数据文件只重新生成，不 git commit/push；是否提交由 glorysdj 决定。
- 作业一次只跑一个（running 时再触发返回 already）。
- 需要网络（HF/GitHub，走 ~/.bashrc 的代理）。可选 `REFRESH_KEY` 环境变量：设置后
  dispatch 必须带一致 key（前端自动带 `window.__RF_KEY`）。默认只绑 127.0.0.1。
- charts 链实测约 2–15 分钟（视 HF 限流）；HF 429 属单模型级容错，与 CI 相同。
