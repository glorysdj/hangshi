#!/usr/bin/env python3
"""hangshi 本地刷新服务：静态托管 web/ + 前端「⚡ 拉取新数据」按钮触发的更新端点。

用法（在任意目录均可，脚本自己定位仓库根）：
    python3 tooling/refresh-server/server.py                # 默认 127.0.0.1:8021（glorysdj 站点惯用端口）
    python3 tooling/refresh-server/server.py --port 8090 --host 127.0.0.1

然后浏览器打开 http://127.0.0.1:8021/ —— 页面启动时会探测 /local/status，
探测到本服务后，各 tab 的「⚡ 拉取新数据」直接触发本机脚本链（不走 GitHub Actions），
跑完自动只刷新该按钮所在模块。

端点：
    GET  /local/status  -> 空闲/运行中的作业状态（JSON）
    POST /local/refresh -> {"module":"charts|frames|agents|ana"} 启动作业；已在跑则返回 already

脚本链与 .github/workflows/update-models.yml 的同名步骤一致；
critical 步骤失败 -> 作业 failed，optional 步骤（continue-on-error）失败只记 errors。
本服务只重新生成数据文件，不做 git commit/push（提交与否由 glorysdj 决定）。

可选环境变量 REFRESH_KEY：设置后 /local/refresh 必须带一致的 key（前端自动带 window.__RF_KEY）。
默认绑 0.0.0.0:8021（同网段设备可访问 http://<本机IP>:8021/；公网/公司网暴露建议配 key）。
"""
import argparse
import json
import os
import pathlib
import subprocess
import threading
import datetime
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
WEB = ROOT / "web"
LOGDIR = HERE / "logs"
STEP_TIMEOUT = 1800  # 单步上限 30 分钟

# module -> [ [script, optional?, 中文步骤名] ... ]，与 workflow 步骤对齐
# script 可为路径或 [路径, 参数...]
CHAINS = {
    "charts": [
        [["tooling/discover_new.py", "--apply"], False, "发现新模型"],
        ["tooling/scrape_gallery.py", False, "抓取画廊"],
        ["tooling/update_configs.py", False, "更新上游配置"],
        ["tooling/fill_dates.py",     False, "发布日期"],
        ["tooling/fill_stats.py",     False, "热度统计"],
        ["tooling/gen_models_md.py",  False, "重建清单"],
        ["tooling/gen_web_data.py",   False, "重建前端数据"],
        ["tooling/fetch_perf.py",     True,  "拉性能分"],
        ["tooling/gen_home_data.py",  False, "刷新主页总览"],
    ],
    "frames": [["tooling/gen_frames_data.py",     False, "刷新框架星史"],
               ["tooling/gen_home_data.py",       False, "刷新主页总览"]],
    "agents": [["tooling/gen_agent_data.py",      False, "刷新Agent星史"],
               ["tooling/gen_home_data.py",       False, "刷新主页总览"]],
    "ana":    [["tooling/gen_frame_analysis.py",  False, "刷新框架分析"],
               ["tooling/gen_home_data.py",       False, "刷新主页总览"]],
}

LOCK = threading.Lock()
JOB = None  # 当前/最近一次作业的状态 dict；None = 从未跑过


def now():
    return datetime.datetime.now().isoformat(timespec="seconds")


def run_job(module):
    """在后台线程里按链跑脚本；全程写日志文件，状态写回 JOB。"""
    global JOB
    chain = CHAINS[module]
    log = LOGDIR / f"refresh-{datetime.datetime.now():%Y%m%d-%H%M%S}-{module}.log"
    job = {
        "status": "running", "module": module, "started_at": now(), "finished_at": None,
        "current": 0, "total": len(chain), "log": str(log), "errors": [],
        "steps": [{"script": pathlib.Path(s[0] if isinstance(s, list) else s).stem,
                   "label": label, "state": "pending"}
                  for s, _, label in chain],
    }
    with LOCK:
        JOB = job
    with open(log, "a", encoding="utf-8") as lf:
        lf.write(f"# refresh job module={module} started={job['started_at']}\n")
        lf.flush()
        failed = False
        for i, (script, optional, _label) in enumerate(chain):
            job["current"] = i
            job["steps"][i]["state"] = "running"
            cmd = ["python3", "-I"] + (script if isinstance(script, list) else [script])
            lf.write(f"\n$ {' '.join(cmd)}\n")
            lf.flush()
            try:
                r = subprocess.run(cmd, cwd=ROOT, env=os.environ,
                                   stdout=lf, stderr=subprocess.STDOUT, timeout=STEP_TIMEOUT)
                rc = r.returncode
            except subprocess.TimeoutExpired:
                rc = -1
                lf.write(f"(timeout after {STEP_TIMEOUT}s)\n")
            lf.write(f"(exit {rc})\n")
            lf.flush()
            job["steps"][i]["state"] = "done" if rc == 0 else "failed"
            if rc != 0:
                job["errors"].append({"script": script, "exit": rc, "optional": optional})
                if not optional:
                    failed = True
                    break
        job["status"] = "failed" if failed else "completed"
        job["current"] = len(chain)
        job["finished_at"] = now()
        lf.write(f"\n# job {job['status']} at {job['finished_at']}\n")
    # 让下一个作业能启动：running 状态已离开
    with LOCK:
        pass  # JOB 原地保留（status 已非 running），作为最近一次记录


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(WEB), **kw)

    def log_message(self, fmt, *args):  # 只报异常请求，避免刷屏
        code = args[1] if len(args) > 1 else ""
        if str(code).startswith(("4", "5")):
            super().log_message(fmt, *args)

    def _cors(self):
        # 允许线上 Pages（https）页面跨源连本机 8090：浏览器把 127.0.0.1/localhost
        # 视为可信源，https 页 fetch http://127.0.0.1 不属混合内容；跨源只需 CORS。
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if self.path.split("?")[0] in ("/local/status", "/local/refresh"):
            self.send_response(204)
            self._cors()
            # Chrome 从公网页访问本机端点要求 Private-Network 预检放行
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        return self._json({"error": "unknown endpoint"}, 405)

    def do_GET(self):
        if self.path.split("?")[0] == "/local/status":
            with LOCK:
                j = dict(JOB) if JOB else {"status": "idle"}
                if "steps" in j:
                    j["steps"] = [dict(s) for s in j["steps"]]
            j["service"] = "hangshi-refresh-local"
            j["ok"] = True
            return self._json(j)
        return super().do_GET()

    def do_HEAD(self):
        if self.path.split("?")[0] == "/local/status":
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        return super().do_HEAD()

    def do_POST(self):
        if self.path.split("?")[0] != "/local/refresh":
            return self._json({"error": "unknown endpoint"}, 404)
        try:
            n = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            body = {}
        key = os.environ.get("REFRESH_KEY")
        if key and body.get("key") != key:
            return self._json({"ok": False, "error": "unauthorized"}, 401)
        module = body.get("module") or "charts"
        if module not in CHAINS:
            return self._json({"ok": False, "error": f"unknown module {module!r}"}, 400)
        with LOCK:
            if JOB and JOB["status"] == "running":
                return self._json({"ok": True, "already": True,
                                   "module": JOB["module"], "status": "running"})
        threading.Thread(target=run_job, args=(module,), daemon=True).start()
        return self._json({"ok": True, "module": module})


def main():
    ap = argparse.ArgumentParser(description="hangshi 本地刷新服务")
    ap.add_argument("--host", default="0.0.0.0")  # 局域网可访问；只想本机用加 --host 127.0.0.1
    ap.add_argument("--port", type=int, default=8021)
    a = ap.parse_args()
    LOGDIR.mkdir(parents=True, exist_ok=True)
    srv = ThreadingHTTPServer((a.host, a.port), Handler)
    print(f"hangshi refresh-server on http://{a.host}:{a.port}/  (web: {WEB})")
    print(f"job logs: {LOGDIR}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
