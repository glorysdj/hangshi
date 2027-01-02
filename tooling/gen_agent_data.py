#!/usr/bin/env python3
"""Agent 框架图数据：GitHub stars 随时间变化（供 web tab「Agent 框架图」）。

管线与 gen_frames_data.py 完全同款（2026-12-17 从其实例化）：
本环境 GitHub REST/GraphQL stargazers 接口已下线（REST 404 / GraphQL 0），
改用两段拼合：
  1. 精确锚点：GitHub API 的 stargazers_count + created_at（当前值、创建点）；
  2. 历史曲线：star-history.com 的 SVG（其数据源 = stargazers starred_at）。
     曲线经 rough.js 手绘（±1-2px 抖动），按坐标标注反解、按 x 分桶取均值
     压掉抖动，再逐日采样重建；读数精度约 ±0.3k（舍入到 100）。页面上
     历史读数一律带 ~，当前值取 GitHub API 精确值。

每仓增量/曝光字段（2026-12-31 与框架图同款新增，只加字段、旧结构不动）：
  delta30 / delta90：末点 stars − 约 30/90 天前的 stars。取 history 上
    (末点日期−窗口) 的线性内插值（history 点约 2 天一个，窗口误差 ±2 天），
    与框架图 g30 同款口径；history 不足窗口时取最早点 [created, 0]，
    即「建仓以来全涨」（新仓天然进榜）。中间点是重建口径，增量同为近似值。
  trend_dates / trend_days：近 TREND_DAYS 天（默认 90）上过 GitHub Trending
    的日期列表 / 次数。源 = GitHub 仓 larsbijl/trending_archive（2014-08 起
    每日存档 github.com/trending 分语言榜单；Trend 本身无全语言榜，此口径即
    官方榜单全集）。存档抓不到时整轮跳过这两个字段（前端按缺省容错），
    TREND=0 可强制关闭抓取。
  desc：GitHub API repo 的 description（简介，无描述/仓已删除时为空串）。
  注：deltas()/trend_map() 为 gen_frames_data.py 同款口径的独立副本
  （两脚本互不 import，防缠死；改口径时两处同步）。

增量与并行（2026-12-31 提速三件套，与 gen_frames_data.py 同款口径）：
  默认增量：OUT 已有 agents.json 时复用旧文件每仓 history，只补末点之后的新增点
    （GitHub API 现值锚点 + 尾窗线性摊平，理由见 extend_history），不再全量重拉
    star-history/Wayback；某仓末点距今 ≤ AGENTS_STALE_DAYS 天（默认 3）→ 本轮该仓
    完全不发网络请求。Trending 守卫（glorysdj 2026-12-31）：近 STALE_DAYS 天上过
    Trending 的仓即使末点够新也强制实抓（跳过网络会把尖峰摊平、与 trend_days 矛盾；
    抓后仍只补尾窗）；trend 本轮为空（TREND=0/存档失败）时守卫无从判断、不生效。
    无 json（首跑）、AGENTS_FULL=1、created 对不上、末点距今 >
    EXTEND_MAX_DAYS（30 天）→ 退回原全量管线（行为=改造前）。旧 AGENTS_RESUME=1
    语义并入增量默认（当日末点必在窗口内 → 复用），env 仍接受。
  trend 字段同步增量：json meta 新增 trend_cache={"through":…, "days":{…}}，
    每轮只抓未处理过的日档（详见 trend_map；本清单过滤、全量重拉补全近窗）。
  网络抓取 ThreadPoolExecutor 并发（AGENTS_WORKERS，默认 6），403/429 退避不变；
    输出顺序 = REPOS 定义序（稳定，json diff 无乱序噪音）。
  path 字段（2026-12-31 新增，与 gen_frames_data 同款）：条目 path = 主入库来源
    模型目录 HF 路径（models.json org/name 匹配，无则空串），tooling/path_map.json
    由 build_path_map.py 生成；Trending 候选步在册判断 = repo ∪ path。

新 env：AGENTS_FULL=1 · AGENTS_STALE_DAYS（默认 3）· AGENTS_WORKERS（默认 6）；
        WAYBACK / TREND / TREND_DAYS / AGENTS_RESUME 行为不变。

用法：python3 -I tooling/gen_agent_data.py
输出：web/data/agents.json
"""
import base64
import json, os, re, shutil, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, date, timedelta, timezone
from pathlib import Path


def gh_bin():
    p = shutil.which("gh")
    return p or str(Path.home() / "glorysdj" / "bin" / "gh")


GH = gh_bin()

# Agent 框架图仓清单（2026-12-17 首波定稿：GitHub topic/关键词巡检 450 候选 →
# 按「agent 框架」口径人工圈定 90 仓、2026-12-17 二波补 5 仓、三波补 Skydive 线 4 仓、
# 2026-12-22 四波补 Skydive 平替 6 仓；2026-12-31 撤 UI-TARS-desktop 仓
# （已从 GitHub 删除 404、无重定向，glorysdj 拍板撤出），共 105；2027-01-03 收录口径复核定稿的漏收大仓 28 仓，共 133；2027-01-03 撤 AutoGen、TaskWeaver、Flowise、gpt-engineer、AgentGPT、UI-TARS 六仓（gh api 实测均 archived=true 已归档，照 2026-12-31 撤 UI-TARS-desktop 先例，glorysdj 拍板撤出），共 127；2027-01-03 补 Robot Use 策略层 9 仓（openvla、Isaac GR00T、diffusion_policy、mobile-aloha、starVLA、dexbotic、aloha、octo、RDT），共 136。
# robot 类口径（2027-01-03 定）：收机器人策略／VLA 模型／模仿学习与策略学习框架；仿真器与物理引擎一律不收（Genesis、MuJoCo、CARLA、isaac-sim/IsaacLab、ManiSkill、robosuite、bullet4 等＝环境层）；commaai/openpilot 暂不收（非 VLA/LLM 驱动的机器人 agent，待 glorysdj 点头）；GUI-VLA（Mininglamp-AI/Mano-P、showlab/ShowUI）归 computer 不归 robot；
# awesome 清单 / 教程 / skills 合集 / 聊天 UI /
# RAG·爬取基建 / 安全·交易等域应用一律不收）。类别见 web/data/agent_meta.json。
REPOS = {
    # ---- 编排框架 / SDK ----
    "langchain-ai/langchain": "LangChain",
    "langchain-ai/langgraph": "LangGraph",
    "langchain-ai/langgraphjs": "LangGraph.js",
    "langchain-ai/deepagents": "DeepAgents",
    "ag2ai/ag2": "AG2",
    "microsoft/semantic-kernel": "Semantic Kernel",
    "crewAIInc/crewAI": "CrewAI",
    "FoundationAgents/MetaGPT": "MetaGPT",
    "OpenBMB/ChatDev": "ChatDev",
    "OpenBMB/XAgent": "XAgent",
    "camel-ai/camel": "CAMEL",
    "huggingface/smolagents": "smolagents",
    "agentscope-ai/agentscope": "AgentScope",
    "openai/swarm": "Swarm",
    "openai/openai-agents-python": "OpenAI Agents SDK",
    "pydantic/pydantic-ai": "PydanticAI",
    "agno-agi/agno": "Agno",
    "letta-ai/letta": "Letta",
    "microsoft/promptflow": "PromptFlow",
    "julep-ai/julep": "Julep",
    "genkit-ai/genkit": "Genkit",
    "vercel/ai": "Vercel AI SDK",
    "mastra-ai/mastra": "Mastra",
    "VoltAgent/voltagent": "VoltAgent",
    "google/adk-python": "Google ADK",
    "google/adk-js": "ADK JS",
    "google/adk-java": "ADK Java",
    "google/ax": "Google AX",
    "strands-agents/harness-sdk": "Strands Agents",
    "elizaOS/eliza": "ElizaOS",
    "SciSharp/BotSharp": "BotSharp",
    "agentuniverse-ai/agentUniverse": "agentUniverse",
    "trpc-group/trpc-agent-go": "trpc-agent-go",
    "AgentEra/Agently": "Agently",
    "wanxingai/LightAgent": "LightAgent",
    "agentjido/jido": "Jido",
    "ThousandBirdsInc/chidori": "chidori",
    "yomorun/yomo": "Yomo",
    "go-kratos/blades": "Blades",
    "clacky-ai/openclacky": "OpenClacky",
    "evalstate/fast-agent": "fast-agent",
    "DemonDamon/AgenticX": "AgenticX",
    "ShenSeanChen/waku-agent": "waku-agent",
    "TencentCloudADP/youtu-agent": "Youtu-Agent",
    "google-antigravity/antigravity-sdk-python": "Antigravity SDK",
    "kagent-dev/kagent": "Kagent",
    # ---- 2027-01-03 收录漏收大仓（口径复核定稿）----
    "microsoft/agent-framework": "Agent Framework",
    "omnigent-ai/omnigent": "Omnigent",
    # ---- 低代码 / 平台 ----
    "langgenius/dify": "Dify",
    "langflow-ai/langflow": "Langflow",
    "n8n-io/n8n": "n8n",
    "kortix-ai/CompanyOS": "Suna",
    "CopilotKit/CopilotKit": "CopilotKit",
    "ComposioHQ/composio": "Composio",
    "activepieces/activepieces": "Activepieces",
    "1Panel-dev/MaxKB": "MaxKB",
    "paperclipai/paperclip": "Paperclip",
    # ---- Coding Agent / harness（下六仓 babyagi…QwenPaw 是经典自主代理/助手应用，kind 归编排框架与低代码）----
    "openclaw/openclaw": "OpenClaw",
    "anomalyco/opencode": "OpenCode",
    "stablyai/orca": "Orca",
    "deepseek-ai/deepseek-harness": "DeepSeek Harness",
    "NousResearch/hermes-agent": "Hermes-Agent",
    "google-gemini/gemini-cli": "Gemini CLI",
    "OpenHands/OpenHands": "OpenHands",
    "SWE-agent/SWE-agent": "SWE-agent",
    "Aider-AI/aider": "Aider",
    "cline/cline": "Cline",
    "aaif-goose/goose": "Goose",
    "ruvnet/ruflo": "Ruflo",
    "herdrdev/herdr": "Herdr",
    "kilo-org/kilocode": "Kilo Code",
    "codewhale-hq/Codewhale": "Codewhale",
    "tinyhumansai/openhuman": "OpenHuman",
    "openinterpreter/openinterpreter": "Open Interpreter",
    "yoheinakajima/babyagi": "BabyAGI",
    "Significant-Gravitas/AutoGPT": "AutoGPT",
    "HKUDS/nanobot": "nanobot",
    "zhayujie/CowAgent": "CowAgent",
    "agentscope-ai/QwenPaw": "QwenPaw",
    "anthropics/claude-code": "Claude Code",
    "openai/codex": "Codex CLI",
    "ultraworkers/claw-code": "Claw Code",
    "earendil-works/pi": "Pi",
    "QwenLM/qwen-code": "Qwen Code",
    "bytedance/trae-agent": "Trae Agent",
    # ---- Browser Use ----
    "browser-use/browser-use": "Browser Use",
    "browserbase/stagehand": "Stagehand",
    "Skyvern-AI/skyvern": "Skyvern",
    "nanobrowser/nanobrowser": "Nanobrowser",
    # ---- Computer Use ----
    "jackwener/OpenCLI": "OpenCLI",
    "Core-Mate/OpenGUI": "OpenGUI",
    "trycua/cua": "cua",
    "vercel-labs/agent-desktop": "agent-desktop",
    "simular-ai/Agent-S": "Agent S",
    "OthersideAI/self-operating-computer": "Self-Operating Computer",
    "microsoft/magentic-ui": "MagenticLite",
    # ---- 记忆层 ----
    "mem0ai/mem0": "Mem0",
    "getzep/graphiti": "Graphiti",
    "topoteretes/cognee": "Cognee",
    "hindsightai/hindsight": "Hindsight",
    "thedotmack/claude-mem": "Claude-Mem",
    "volcengine/OpenViking": "OpenViking",
    "supermemoryai/supermemory": "Supermemory",
    "MemoriLabs/Memori": "Memori",
    "NevaMind-AI/memU": "memU",
    "EverMind-AI/EverOS": "EverOS",
    # ---- 研究代理 ----
    "assafelovic/gpt-researcher": "GPT-Researcher",
    "bytedance/deer-flow": "DeerFlow",
    "MiroMindAI/MiroFlow": "MiroFlow",
    "karpathy/autoresearch": "autoresearch",
    "stanford-oval/storm": "STORM",
    "Alibaba-NLP/DeepResearch": "Tongyi DeepResearch",
    "LearningCircuit/local-deep-research": "Local Deep Research",
    "MiroMindAI/MiroThinker": "MiroThinker",
    # ---- 二波补充（2026-12-17）Computer Use：UI-TARS 系 / 手机 GUI 代理 ----
    "X-PLUG/MobileAgent": "Mobile-Agent",
    # ---- 二波补充 Robot Use ----
    "huggingface/lerobot": "LeRobot",
    "Physical-Intelligence/openpi": "openpi",
    # ---- 2027-01-03 补 Robot Use：机器人策略/VLA 模型/策略学习框架（glorysdj 拍板）----
    "openvla/openvla": "OpenVLA",
    "NVIDIA/Isaac-GR00T": "Isaac GR00T",
    "real-stanford/diffusion_policy": "Diffusion Policy",
    "MarkFzp/mobile-aloha": "Mobile ALOHA",
    "starVLA/starVLA": "starVLA",
    "dexmal/dexbotic": "Dexbotic",
    "tonyzhaozh/aloha": "ALOHA",
    "octo-models/octo": "Octo",
    "thu-ml/RoboticsDiffusionTransformer": "RDT-1B",
    # ---- 二波补充 Skydive 线（语音+屏幕 computer-use，2026-12-17 三波）----
    "walidboulanouar/freefall": "freefall",
    "Anil-matcha/open-skydive": "open-skydive",
    "saadkamal/opensky": "OpenSky",
    "lymvista/DeskDive": "DeskDive",
    # ---- 四波补充 Skydive 平替（2026-12-22，GitHub skydive 榜 + computer-use 新仓巡检）----
    "web-casa/divemakeup": "Divemakeup",
    "milind-soni/tiptour-macos": "TipTour",
    "icodehq/icode-dive": "icode-dive",
    "MiG-NJU/MiniSkydive": "MiniSkydive",
    "Valen-Team/Valen-Skydive": "open-skydive (Valen)",
    "EschatiaLabs/localdive": "localdive",
}
OUT = Path(__file__).resolve().parent.parent / "web" / "data" / "agents.json"
# path 字段（2026-12-31 发现步配套，gen_frames_data 同款）：主入库来源模型目录 HF 路径，
# = models.json 按 org/name 匹配条目 path（无对应模型 → 空串）；build_path_map.py 生成。
try:
    PATH_MAP = json.loads((Path(__file__).resolve().parent / "path_map.json").read_text())
except Exception:
    PATH_MAP = {}
STEP_DAYS = 2  # 采样步长
TREND_REPO = "larsbijl/trending_archive"  # GitHub Trending 每日存档（2014-08 起，日更，分语言榜）
TREND_DAYS = int(os.environ.get("TREND_DAYS", "90"))
# 存档行格式 = `* [owner/repo](https://github.com/owner/repo): 描述`；按 URL 取仓名最稳
TREND_LINE = re.compile(r"\]\(https://github\.com/([A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+)/?\)")
MONTHS = {m: i + 1 for i, m in enumerate(
    ["January", "February", "March", "April", "May", "June",
     "July", "August", "September", "October", "November", "December"])}
STALE_DAYS = int(os.environ.get("AGENTS_STALE_DAYS", "3"))     # 末点距今 ≤ 此天数 → 该仓跳过网络
EXTEND_MAX_DAYS = 30                                           # 末点距今 > 此天数 → 退回全量重建尾窗
WORKERS = int(os.environ.get("AGENTS_WORKERS", "6"))           # 网络抓取并发（ThreadPool）
TREND_KEEP = {r.lower() for r in REPOS}  # trend 存档按日只保留本清单内仓（trend 只查本清单；控 json 体积）


def repo_meta(repo):
    r = subprocess.run([GH, "api", f"repos/{repo}"],
                       capture_output=True, text=True, check=True)
    m = json.loads(r.stdout)
    return m["html_url"], int(m["stargazers_count"]), m["created_at"][:10], (m.get("description") or "")


def get_svg(repo, retries=4):
    req = urllib.request.Request(
        f"https://api.star-history.com/svg?repos={repo}",
        headers={"User-Agent": "hangshi-frames"})
    for k in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read().decode()
        except urllib.error.HTTPError as e:
            if e.code in (403, 429) and k < retries - 1:
                time.sleep(20 * (k + 1))
                continue
            raise


TICK_RE = re.compile(r'<text[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\)"[^>]*>([^<]*)</text>')
CMD_RE = re.compile(r"([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)")
NUM_RE = re.compile(r"[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?")


def parse_ticks(svg, created, today):
    """返回 stars_of(y)->stars 与 px_of(date)->x（同一 plot 局部坐标系）。"""
    xticks, yticks = [], []
    for m in TICK_RE.finditer(svg):
        x, y, lab = float(m[1]), float(m[2]), m[3].strip()
        if y > 400 and (re.fullmatch(r"20\d\d", lab) or lab in MONTHS):
            xticks.append((x, lab))
        elif x <= 0:
            if not lab:
                val = 0
            else:
                lab2 = lab.replace(",", "")
                if lab2[-1] in "Kk":      # 小仓库刻度会写成 "0.5K"/"0.5k"（大小写均有实测）
                    val = int(float(lab2[:-1]) * 1000)
                else:
                    val = int(float(lab2))  # 极小仓库还有 "0.5" 这类裸小数刻度（2026-12-15 exllamav2 实测）
            yticks.append((y, val))
    if len(yticks) < 2:
        raise RuntimeError(f"too few y ticks: {len(yticks)}")
    y0, v0 = max(yticks)                    # 屏幕 y 最大 = 最底 = blank tick (stars 0)
    assert v0 == 0, "lowest y tick must be the blank zero tick"
    yk, vk = max(yticks, key=lambda p: p[1])
    stars_of = lambda y: (y0 - y) * vk / (y0 - yk)

    # x 标注 = 时间刻度起点（年份=1月1日，月份=当月1日）；给月份序列配年份。
    # 刻度 <2 个时用回退锚点：唯一刻度 + 绘图右缘 (px=700, 日期=today)；全无刻度则 created→today。
    first = date.fromisoformat(created)
    end = date.fromisoformat(today)
    if len(xticks) >= 2:
        best = None
        for start_year in range(end.year, first.year - 1, -1):
            pts, yy, prev_mo = [], start_year, 13
            ok = True
            for _, lab in xticks:
                if re.fullmatch(r"20\d\d", lab):
                    yy, mo = int(lab), 1
                else:
                    mo = MONTHS[lab]
                    if pts and mo <= prev_mo:
                        yy += 1
                if yy > end.year:
                    ok = False
                    break
                pts.append(date(yy, mo, 1))
                prev_mo = mo
            if not ok or len(pts) != len(xticks):
                continue
            if pts[0] >= first and pts[-1] <= end + timedelta(days=45):
                best = pts
                break
        if best is None:
            raise RuntimeError("cannot fit x-tick years")
        px1, t1 = xticks[0][0], best[0]
        px2, t2 = xticks[-1][0], best[-1]
    elif len(xticks) == 1:
        px1, lab = xticks[0]
        cands = ([date(int(lab), 1, 1)] if re.fullmatch(r"20\d\d", lab)
                 else [date(y, MONTHS[lab], 1) for y in range(end.year, first.year - 1, -1)])
        ok = [d for d in cands if first <= d <= end] or [d for d in cands if d <= end][-1:]
        if not ok:
            raise RuntimeError(f"x tick month {lab} outside repo life")
        px1, t1, px2, t2 = px1, ok[-1], 700.0, end
    else:
        px1, t1, px2, t2 = 0.0, first, 700.0, end
    if t2 == t1 or px2 == px1:
        # 单刻度与右锚重叠等退化情形 → 退回无刻度锚点（created→today 线性，同 else 分支口径）
        px1, t1, px2, t2 = 0.0, first, 700.0, end
    if t2 == t1 or px2 == px1:
        raise RuntimeError("degenerate x scale")
    px_per_day = (px2 - px1) / (t2 - t1).days
    px_of = lambda d: px1 + (d - t1).days * px_per_day
    return stars_of, px_of


def flatten_path(svg, steps=12):
    """数据曲线（d 最长的 path，rough.js 手绘）展平为折线点，plot 局部坐标。"""
    ds = re.findall(r'<path[^>]*\bd="([^"]+)"', svg)
    d = max(ds, key=len)
    pts, cx, cy, subx, suby, pcx, pcy, pcmd = [], 0.0, 0.0, 0.0, 0.0, None, None, ""
    def cubic(ax, ay, x1, y1, x2, y2, x, y):
        nonlocal cx, cy
        for k in range(1, steps + 1):
            t = k / steps
            pts.append(((1 - t) ** 3 * ax + 3 * (1 - t) ** 2 * t * x1
                        + 3 * (1 - t) * t * t * x2 + t ** 3 * x,
                        (1 - t) ** 3 * ay + 3 * (1 - t) ** 2 * t * y1
                        + 3 * (1 - t) * t * t * y2 + t ** 3 * y))
        cx, cy = x, y
    def quad(ax, ay, x1, y1, x, y):
        nonlocal cx, cy
        for k in range(1, steps + 1):
            t = k / steps
            pts.append(((1 - t) ** 2 * ax + 2 * (1 - t) * t * x1 + t * t * x,
                        (1 - t) ** 2 * ay + 2 * (1 - t) * t * y1 + t * t * y))
        cx, cy = x, y
    for cmd, arg in CMD_RE.findall(d):
        vals = [float(v) for v in NUM_RE.findall(arg)]
        rel = cmd.islower()
        u = cmd.upper()
        while vals:
            ox, oy = (cx, cy) if rel else (0.0, 0.0)  # 每组参数各自以当前点为基准
            # 相对坐标按轴偏移：偶数位是 x（加 ox），奇数位是 y（加 oy）
            pair = lambda n: [(ox if i % 2 == 0 else oy) + v for i, v in enumerate(vals[:n])]
            if u == "M":
                cx, cy = pair(2)
                subx, suby = cx, cy
                pts.append((cx, cy))
                vals = vals[2:]
                cmd = "l" if rel else "L"
                u = "L"
            elif u == "L":
                cx, cy = pair(2)
                pts.append((cx, cy))
                vals = vals[2:]
            elif u == "H":
                cx = ox + vals[0]
                pts.append((cx, cy))
                vals = vals[1:]
            elif u == "V":
                cy = oy + vals[0]
                pts.append((cx, cy))
                vals = vals[1:]
            elif u == "C" and len(vals) >= 6:
                x1, y1, x2, y2, x, y = pair(6)
                cubic(cx, cy, x1, y1, x2, y2, x, y)
                pcx, pcy = x2, y2
                vals = vals[6:]
            elif u == "S" and len(vals) >= 4:
                if pcmd in ("C", "S"):
                    x1, y1 = 2 * cx - pcx, 2 * cy - pcy
                else:
                    x1, y1 = cx, cy
                x2, y2, x, y = pair(4)
                cubic(cx, cy, x1, y1, x2, y2, x, y)
                pcx, pcy = x2, y2
                vals = vals[4:]
            elif u == "Q" and len(vals) >= 4:
                x1, y1, x, y = pair(4)
                quad(cx, cy, x1, y1, x, y)
                pcx, pcy = x1, y1
                vals = vals[4:]
            elif u == "T" and len(vals) >= 2:
                if pcmd in ("Q", "T"):
                    x1, y1 = 2 * cx - pcx, 2 * cy - pcy
                else:
                    x1, y1 = cx, cy
                x, y = pair(2)
                quad(cx, cy, x1, y1, x, y)
                pcx, pcy = x1, y1
                vals = vals[2:]
            elif u == "A" and len(vals) >= 7:
                # 椭圆弧：跳过 rx ry rot laf sf，终点直线近似（jitter 级误差）
                x, y = vals[5] + ox, vals[6] + oy
                pts.append((x, y))
                cx, cy = x, y
                vals = vals[7:]
            elif u == "Z":
                cx, cy = subx, suby
                pts.append((cx, cy))
            elif u in "CLSQTA":
                break  # 参数不足 = 残数尾巴，忽略
            else:
                raise RuntimeError(f"unhandled path data: {cmd} {vals[:4]}")
        pcmd = u
    return pts


def wayback_points(repo):
    """web.archive.org 月度快照 → 精确 star 读数。本机常被墙，取不到返回 None。"""
    def http(url, timeout=30):
        req = urllib.request.Request(url, headers={"User-Agent": "hangshi-frames"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read().decode("utf-8", "replace")
    try:
        cdx = http("http://web.archive.org/cdx/search/cdx?url=github.com/"
                   f"{repo}&output=json&filter=statuscode:200"
                   "&filter=mimetype:text/html&collapse=timestamp:6", timeout=60)
        rows = json.loads(cdx)[1:]
    except Exception as e:
        print(f"  wayback cdx failed ({e})", file=sys.stderr)
        return None
    if not rows:
        return None
    if len(rows) > 40:  # 均匀抽样，控制请求量
        step = len(rows) / 40
        rows = [rows[int(i * step)] for i in range(40)]
    pts = []
    for row in rows:
        ts = row[0]
        try:
            html = http(f"https://web.archive.org/web/{ts}id_/https://github.com/{repo}")
        except Exception:
            continue
        m = (re.search(r'id="repo-stars-counter-star"[^>]*title="([\d,]+)"', html)
             or re.search(r'"stargazerCount":\s*(\d+)', html))
        if m:
            d = f"{ts[0:4]}-{ts[4:6]}-{ts[6:8]}"
            pts.append([d, int(m.group(1).replace(",", ""))])
    return pts or None


def deltas(hist):
    """(delta30, delta90) = 末点 stars − 约 30/90 天前的 star 值。
    与框架图 g30 同款：在 history 点上对 (末点日期−窗口) 线性内插
    （history 点约 2 天一个 → 窗口误差 ±2 天）；窗口早于历史起点则取
    最早点 [created, 0]，即「建仓以来全涨」。中间点为重建口径（±~0.3k），
    增量同为近似值，前端展示按 ≈ 处理。
    （gen_frames_data.deltas 同款口径的独立副本，两脚本互不 import。）"""
    if not hist:
        return 0, 0
    d0 = date.fromisoformat(hist[0][0])
    dn = date.fromisoformat(hist[-1][0])
    last_s = hist[-1][1]

    def stars_at(t):  # 线性内插；早于起点取起点值
        if t <= d0:
            return hist[0][1]
        prev_d, prev_s = d0, hist[0][1]
        for d0s, s in hist[1:]:
            d = date.fromisoformat(d0s)
            if d >= t:
                if d == prev_d:
                    return s
                return prev_s + (t - prev_d).days / (d - prev_d).days * (s - prev_s)
            prev_d, prev_s = d, s
        return last_s  # 末点日期 = today，窗口日必小于它；兜底防退化

    return (int(round(last_s - stars_at(dn - timedelta(days=30)))),
            int(round(last_s - stars_at(dn - timedelta(days=90)))))


def extend_history(hist, today, exact):
    """增量尾窗：旧末点 (ld, ls) 与精确现值 (today, exact) 之间按 STEP_DAYS 线性
    摊平日点，末点 [today, exact] 精确（全量管线的末点同款锚）。
    口径选「GitHub API 现值 + 线性摊平」而非「重拉 star-history SVG 只取尾段」：
      · 现值是本管线唯一精确星数源（全量末点也用它），零重建噪声；
      · star-history 尾是独立一次重建（±~0.3k），与已缓存中段的旧重建噪声相互独立，
        拼缝处可能出现 ±0.6k 级假跳变，还会把旧中段也带偏的隐患留给单调性修补；
      · 代价 = 尾窗（≤EXTEND_MAX_DAYS 天）内的日级起伏被平滑摊平，形状保真度降低
        （trend 徽章是独立来源不受影响）；超过 30 天则退回全量重建重画历史。
    中间点沿用旧 history（重建口径不变）→ delta30/delta90 的窗口内插点不变。
    （gen_frames_data.extend_history 同款口径的独立副本，两脚本互不 import。）"""
    ld = date.fromisoformat(hist[-1][0])
    ls = hist[-1][1]
    end = date.fromisoformat(today)
    span = (end - ld).days
    hist2 = [list(p) for p in hist]  # 浅拷贝：不改 cache 里的旧条目
    if hist2 and hist2[-1][0] == today:
        hist2.pop()  # 同日重抓（近窗 Trending 守卫强制）→ 旧末点让位给新精确值
    d = ld
    while True:
        d += timedelta(days=STEP_DAYS)
        if d >= end:
            break
        s = ls + (d - ld).days / span * (exact - ls)
        hist2.append([d.isoformat(), max(ls, min(int(round(s)), exact))])  # 单调；取现值上限
    hist2.append([end.isoformat(), exact])
    diff = abs(hist2[-2][1] - exact) if len(hist2) > 1 else 0
    if diff > max(1000, 0.03 * exact):
        print(f"  WARN endpoint diff {diff:,} vs exact {exact:,} (incremental tail gap)",
              file=sys.stderr)
    return hist2


def trend_map(today, old_cache=None, days=TREND_DAYS):
    """larsbijl/trending_archive → (trend, trend_cache)：
    trend = {repo_lower: [ISO 日期, ...]} 近 days 天上过 GitHub Trending（分语言榜）
    的仓与各日；trend_cache = {"through": 已处理到的存档日期（按日档列出的连续
    前缀；抓取失败的空洞不越过、下轮重试）, "days": {日期: [当日上榜 ∩ TREND_KEEP
    的小写仓名]}}，写进 json meta 供下轮增量。
    增量：1 次 trees 列窗口内日档，只 Contents 抓「窗口内且未处理过」的日档
    （通常只有上轮以来的新日；整段窗口重拉只发生在无 trend_cache / 换窗口时）。
    按 TREND_KEEP 过滤为控 json 体积；新增仓的 trend 自加入起计，全量重拉补全近窗。
    单档失败跳过（不写入 days，through 前缀停在空洞前）；trees 整体失败返回
    ({}, old_cache)，本轮不写 trend 字段（与 wayback 同款容错）。TREND=0 关闭。
    （gen_frames_data.trend_map 同款口径的独立副本，两脚本互不 import。）"""
    if os.environ.get("TREND", "1") == "0" or days <= 0:
        return {}, old_cache
    start = (date.fromisoformat(today) - timedelta(days=days)).isoformat()
    days_map = {}
    for d0, v in ((old_cache or {}).get("days") or {}).items():
        if start <= d0 <= today:
            days_map[d0] = set(v)  # 窗口内的旧日档直接复用，不再抓取
    try:
        r = subprocess.run([GH, "api", f"repos/{TREND_REPO}/git/trees/HEAD?recursive=1"],
                           capture_output=True, text=True, check=True)
        listed = []
        for e in json.loads(r.stdout).get("tree", []):
            if e.get("type") != "blob":
                continue
            m = re.search(r"(\d{4}-\d{2}-\d{2})\.md$", e["path"])  # 文件名=日期；自动跳过 *_short.md，兼容各年目录布局
            if m and start <= m.group(1) <= today:
                listed.append((m.group(1), e["path"]))
        listed.sort()
        todo = [(d0, p) for d0, p in listed if d0 not in days_map]
        if todo:
            print(f"  trend 增量：窗口 {start}..{today} 共 {len(listed)} 个日档，本轮新抓 {len(todo)} 个")
        for d0, p in todo:
            try:
                c = subprocess.run([GH, "api", f"repos/{TREND_REPO}/contents/{p}"],
                                   capture_output=True, text=True, check=True)
                md = base64.b64decode(json.loads(c.stdout)["content"]).decode("utf-8", "replace")
            except Exception:
                continue  # 单档失败不拖垮整窗；through 前缀会停在这个空洞前
            days_map[d0] = {m.group(1).lower() for m in TREND_LINE.finditer(md)
                            if m.group(1).lower() in TREND_KEEP}  # 同日多语言榜重复上榜 → set 去重
        through = None
        for d0, _ in listed:
            if d0 in days_map:
                through = d0
            else:
                break
        trend = {}
        for d0, s in days_map.items():
            for rp in s:
                trend.setdefault(rp, []).append(d0)
        return ({k: sorted(v) for k, v in trend.items()},
                {"through": through, "days": {d0: sorted(s) for d0, s in sorted(days_map.items())}})
    except Exception as e:
        print(f"  trend archive failed ({e}) → 本轮跳过 trend 字段", file=sys.stderr)
        return {}, old_cache


def rebuild(svg, created, today, exact, wb=None):
    stars_of, px_of = parse_ticks(svg, created, today)
    buckets = {}
    for x, y in flatten_path(svg):
        b = round(x * 2) / 2
        buckets.setdefault(b, []).append(y)
    xs = sorted(buckets)
    curve = [(x, sum(buckets[x]) / len(buckets[x])) for x in xs]
    cxs = [p[0] for p in curve]
    cys = [p[1] for p in curve]

    def y_at(x):  # 沿曲线线性内插
        if x < cxs[0] or x > cxs[-1]:
            return None
        lo, hi = 0, len(cxs) - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            lo, hi = (mid, hi) if cxs[mid] <= x else (lo, mid)
        t = (x - cxs[lo]) / (cxs[hi] - cxs[lo]) if cxs[hi] > cxs[lo] else 0
        return cys[lo] + t * (cys[hi] - cys[lo])

    first, end = date.fromisoformat(created), date.fromisoformat(today)
    curve, run_max = [], 0
    d = first + timedelta(days=STEP_DAYS)
    while d < end:
        y = y_at(px_of(d))
        if y is not None:
            s = max(0, min(stars_of(y), exact))
            run_max = max(run_max, s)           # 累计星标单调不减
            curve.append([d.isoformat(), int(round(run_max / 100) * 100)])
        d += timedelta(days=STEP_DAYS)

    # Wayback 精确读数优先：7 天窗口内的重建采样点丢掉
    if wb:
        wbset = {x[0] for x in wb}
        wbd = [date.fromisoformat(d0) for d0, _ in wb]
        keep = [c for c in curve
                if not any(abs(date.fromisoformat(c[0]) - wd).days <= 7 for wd in wbd)]
        merged = sorted(keep + [[d0, s] for d0, s in wb], key=lambda p: p[0])
        hist, run = [[created, 0]], 0
        for d0, s in merged:
            run = max(run, s)
            hist.append([d0, s if d0 in wbset else int(round(run / 100) * 100)])
    else:
        hist = [[created, 0]] + curve
    if hist and hist[-1][0] == end.isoformat():
        hist.pop()
    hist.append([end.isoformat(), exact])
    diff = abs(hist[-2][1] - exact) if len(hist) > 1 else 0
    if diff > max(1000, 0.03 * exact):
        print(f"  WARN endpoint diff {diff:,} vs exact {exact:,} (reconstruction tail)",
              file=sys.stderr)
    return hist


def main():
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    # 增量默认（旧 AGENTS_RESUME=1 语义并入：OUT 存在即增量，当日末点必落在
    # ≤STALE_DAYS 窗口 → 复用，env 仍接受、等价默认增量）；AGENTS_FULL=1 强制全链。
    full = os.environ.get("AGENTS_FULL") == "1"
    old = {}
    if OUT.exists() and not full:
        try:
            old = json.loads(OUT.read_text())
        except Exception as exc:
            print(f"  读旧 agents.json 失败 → 退回全量: {exc}", file=sys.stderr)
    cache = {e["repo"]: e for e in old.get("repos", []) if e.get("history")}
    if cache:
        print(f"增量模式：复用旧文件 {len(cache)} 仓条目"
              f"（末点 ≤{STALE_DAYS} 天跳过网络 / ≤{EXTEND_MAX_DAYS} 天只补尾窗 / 更早退回全量）")
    trend, trend_cache = trend_map(today, old.get("trend_cache"))
    if trend:
        print(f"trend archive: 近 {TREND_DAYS} 天 {len(trend)} 个仓上过 Trending")

    def reuse(r, short, c):
        """复用旧条目（原则不发网络），trend 按本轮现值刷新、deltas 照旧 history 重算。"""
        d30, d90 = deltas(c["history"])
        desc = c.get("desc", None)
        if desc is None:  # 旧缓存无 desc（2026-12-31 前生成的文件）→ 补抓一次
            try:
                desc = repo_meta(r)[3]
            except Exception:
                desc = ""
        e = {"repo": r, "short": short, "url": c["url"], "stars": c["stars"],
             "created": c["created"], "history": c["history"], "desc": desc,
             "path": PATH_MAP.get(r, ""),
             "delta30": d30, "delta90": d90}
        if trend:
            td = trend.get(r.lower(), [])
            e["trend_dates"], e["trend_days"] = td, len(td)
        return e

    def fetch(r, short):
        """worker 线程入口：抓取/增补单仓。不抛异常；失败 → 有缓存保旧条目、无缓存 SKIP。
        返回 (entry|None, 一行日志)。"""
        c = cache.get(r)
        try:
            url, stars, created, desc = repo_meta(r)
            hist = None
            if c and c.get("created") == created:  # created 对不上 → 条目不可信，走全量
                try:
                    age = (date.fromisoformat(today) - date.fromisoformat(c["history"][-1][0])).days
                except Exception:
                    age = None
                if age is not None and 0 <= age <= EXTEND_MAX_DAYS:
                    hist = extend_history(c["history"], today, stars)
            if hist is not None:
                note = (f"增量尾窗 {c['history'][-1][0]}→{today}"
                        f"（{len(c['history'])}→{len(hist)} pts）, {stars:,} stars")
            else:
                wb = None if os.environ.get("WAYBACK", "1") == "0" else wayback_points(r)
                if wb:
                    print(f"  {r}: wayback {len(wb)} exact snapshot pts")
                elif os.environ.get("WAYBACK", "1") != "0":
                    print(f"  {r}: wayback unreachable → 仅 star-history 重建（±0.3k）", file=sys.stderr)
                hist = rebuild(get_svg(r), created, today, stars, wb)
                note = f"全量 {len(hist)} pts, {stars:,} stars, created {created}"
        except Exception as exc:
            if c and c.get("history"):
                return reuse(r, short, c), f"抓取失败（{exc}）→ 保留旧条目"
            return None, f"SKIP {r}: {exc}"
        d30, d90 = deltas(hist)
        e = {"repo": r, "short": short, "url": url, "stars": stars,
             "created": created, "history": hist, "desc": desc,
             "path": PATH_MAP.get(r, ""),
             "delta30": d30, "delta90": d90}
        if trend:
            td = trend.get(r.lower(), [])
            e["trend_dates"], e["trend_days"] = td, len(td)
        return e, note

    lo = (date.fromisoformat(today) - timedelta(days=STALE_DAYS)).isoformat()
    entries, todo = {}, []
    for r, short in REPOS.items():
        c = cache.get(r)
        age = None
        if c and c.get("history"):
            try:
                age = (date.fromisoformat(today) - date.fromisoformat(c["history"][-1][0])).days
            except Exception:
                age = None
        recent = [d for d in trend.get(r.lower(), []) if d >= lo]  # Trending 守卫依据
        if age is not None and 0 <= age <= STALE_DAYS and not recent:
            entries[r] = reuse(r, short, c)
            print(f'{r}: 末点 {age} 天前（≤{STALE_DAYS}）→ 跳过网络直接复用'
                  f'（{len(c["history"])} pts, {c["stars"]:,} stars）')
        else:
            if recent and age is not None and 0 <= age <= STALE_DAYS:
                print(f"{r}: 近 {STALE_DAYS} 天上榜 Trending（{', '.join(recent)}）→ 守卫强制实抓")
            todo.append((r, short))
    if todo:
        with ThreadPoolExecutor(max_workers=max(1, min(WORKERS, len(todo)))) as ex:
            results = list(ex.map(lambda t: fetch(*t), todo))  # 保序回收
        for (r, _short), (e, note) in zip(todo, results):
            if e is not None:
                entries[r] = e
            print(f"{r}: {note}")
    repos = [entries[r] for r in REPOS if r in entries]  # 输出顺序 = REPOS 定义序（稳定）
    OUT.parent.mkdir(parents=True, exist_ok=True)
    data = {
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "by": "GitHub Action" if os.environ.get("GITHUB_ACTIONS") else "Ice Bear",
        "source": "当前值/创建点 = GitHub API 精确；历史 = Wayback 快照精确读数为主，"
                  "star-history.com SVG 重建补中间点（±~0.3k）；"
                  "增量模式下旧 history 原样复用、末点后的尾窗按 GitHub 现值线性摊平；"
                  "delta30/delta90 = 末点 stars − history 内插的约 30/90 天前 stars"
                  "（窗口 ±2 天；历史不足窗口时按建仓以来全涨）",
        "repos": repos}
    if trend:
        data["trend_source"] = (f"trend_dates/trend_days = GitHub 仓 {TREND_REPO}"
                                f"（github.com/trending 分语言榜每日存档，窗口 = 近 {TREND_DAYS} 天）")
    if trend_cache:
        data["trend_cache"] = trend_cache
    OUT.write_text(json.dumps(data, ensure_ascii=False) + "\n")
    print(f"wrote {OUT}（{len(repos)} repos：直接复用 {len(REPOS) - len(todo)} · "
          f"抓取 {len(todo)}，并发 {max(1, min(WORKERS, len(todo) or 1))}）")


if __name__ == "__main__":
    main()
