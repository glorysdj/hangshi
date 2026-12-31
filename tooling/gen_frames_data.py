#!/usr/bin/env python3
"""框架图数据：GitHub stars 随时间变化（供 web tab「框架图」）。

本环境的 GitHub REST/GraphQL stargazers 接口已下线（REST 404 / GraphQL 0），
改用两段拼合：
  1. 精确锚点：GitHub API 的 stargazers_count + created_at（当前值、创建点）；
  2. 历史曲线：star-history.com 的 SVG（其数据源 = stargazers starred_at）。
     曲线经 rough.js 手绘（±1-2px 抖动），按坐标标注反解、按 x 分桶取均值
     压掉抖动，再逐日采样重建；读数精度约 ±0.3k（舍入到 100）。页面上
     历史读数一律带 ~，当前值取 GitHub API 精确值。

每仓增量/曝光字段（2026-12-31 框架图改造新增，只加字段、旧结构不动）：
  delta30 / delta90：末点 stars − 约 30/90 天前的 stars。取 history 上
    (末点日期−窗口) 的线性内插值（history 点约 2 天一个，窗口误差 ±2 天），
    与页面旧 g30 同款口径；history 不足窗口时取最早点 [created, 0]，
    即「建仓以来全涨」（新仓天然进榜）。中间点是重建口径，增量同为近似值。
  trend_dates / trend_days：近 TREND_DAYS 天（默认 90）上过 GitHub Trending
    的日期列表 / 次数。源 = GitHub 仓 larsbijl/trending_archive（2014-08 起
    每日存档 github.com/trending 分语言榜单；Trend 本身无全语言榜，此口径即
    官方榜单全集）。存档抓不到时整轮跳过这两个字段（前端按缺省容错），
    TREND=0 可强制关闭抓取。

增量与并行（2026-12-31 提速三件套；全量重拉实测 frames 段 77 分钟，改后为分钟级）：
  默认增量：OUT 已有 frames.json 时复用旧文件每仓 history，只补末点之后的新增点，
    不再全量重拉 star-history/Wayback。口径 = GitHub API 现值锚点 + 尾窗线性摊平
    （选它的理由见 extend_history；star-history 重建尾是 ±0.3k 噪声且与已缓存
    中段噪声独立，拼缝跳变更大，故不取）。
  跳过网络：某仓 history 末点距今 ≤ FRAMES_STALE_DAYS 天（默认 3）→ 本轮该仓
    完全不发网络请求，复用旧条目（日更链下末点通常 ≤1 天 → 大多数仓直接复用，
    这正是日跑成本压到分钟级的主因）。
  Trending 守卫（glorysdj 2026-12-31）：某仓近 STALE_DAYS 天上过 Trending → 即使
    末点够新也不复用旧尾、强制走抓取——Trending 周正是真实尖峰期，跳过网络会把
    尖峰摊平成假曲线、与 trend_days 字段自相矛盾。抓后仍只补尾窗（≈1 次 gh api，
    不重画历史）。trend 本轮为空（TREND=0/存档失败）→ 无从判断，守卫不生效。
  退回全量：无 json（首跑）、FRAMES_FULL=1、旧条目 created 对不上、末点距今 >
    EXTEND_MAX_DAYS（30 天，太长线性摊平失真）→ 走原全量管线（行为=改造前）。
  旧 FRAMES_RESUME=1 语义并入增量默认（当日末点必在 ≤3 天窗口 → 复用，效果
    同旧「只重抓缺失/失败的」），env 仍接受、等价默认增量。
  trend 字段同步增量：json meta 新增 trend_cache = {"through": 已处理到的存档
    日期（连续前缀，失败空洞不越过、下轮补）, "days": {日: [当日上榜 ∩ 本清单的
    小写仓名]}}；每轮只 1 次 trees 列日期 + 只抓未处理过的日文件（通常只有上轮
    以来的新日）。按本清单过滤是为控 json 体积（trending 全量存档很大）；新增仓
    的 trend 自加入日起计，全量重拉（FRAMES_FULL=1）会补全近窗。
  网络抓取用 ThreadPoolExecutor 并发（FRAMES_WORKERS，默认 6；runner 有
    GITHUB_TOKEN，额度 5000/h 够用），get_svg 403/429 退避逻辑不变；输出顺序 =
    REPOS 定义序（稳定，json diff 不因并行乱序产生噪音）。
  path 字段（2026-12-31 新增，glorysdj 拍板）：每仓条目加 path = 主入库来源模型
    目录的 HF 路径（models.json 按 org/name 匹配条目的 path，无对应模型 → 空串）。
    映射由 tooling/build_path_map.py 可重跑生成并提交，CI 只读；Trending 未入库
    候选步（tooling/trending_candidates.py）的在册判断 = repo ∪ path 两层。

新 env：FRAMES_FULL=1（强制全链）· FRAMES_STALE_DAYS（跳过网络窗口天数，默认 3）·
        FRAMES_WORKERS（并发数，默认 6）；WAYBACK / TREND / TREND_DAYS /
        FRAMES_RESUME 行为不变（RESUME 见上，等价默认增量）。

用法：python3 -I tooling/gen_frames_data.py
输出：web/data/frames.json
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

REPOS = {
    "vllm-project/vllm": "vLLM",
    "sgl-project/sglang": "SGLang",
    "Niko1221/Strata": "Strata",
    "JustVugg/colibri": "Colibri",
    "deepseek-ai/DeepInfer": "DeepInfer",
    "FlashML-org/FreeToken": "FreeToken",
    "lightseekorg/tokenspeed": "TokenSpeed",
    "Neroued/ninfer": "NInfer",
    "syv-ai/HyperQwen": "HyperQwen",
    "ashhart/TensorFold": "TensorFold",
    "mw00/project-maya": "Maya",
    "NVIDIA/hyperflare-inference": "HyperFlare",
    "FutureMLS-Lab/FlashStates": "FlashStates",
    "pegainfer-project/kern": "Kern",
    "ggml-org/llama.cpp": "llama.cpp",
    "ollama/ollama": "Ollama",
    "nxtlvlyt/b-line": "B-Line",
    "niluthon/xenithium": "Xenithium",
    "atomicbot-ai/atomic-chat": "Atomic-Chat",
    "ai-dynamo/dynamo": "Dynamo",
    "llm-d/llm-d": "llm-d",
    "mit-han-lab/EvolvingInfra": "EvolvingInfra",
    "simplexai-labs/PolyStrata": "PolyStrata",
    "antirez/ds4": "DwarfStar",
    "incoai/splash": "Splash",
    "gufo-org/gufo": "Gufo",
    "jundot/omlx": "oMLX",
    "magnitudedev/magnitude": "Magnitude",
    "jesdga95/basalt": "Basalt",
    "opensetlabs/openset-llm": "OpenSet-LLM",
    "Luce-Org/lucebox": "Lucebox",
    "openlake-project/openlake": "OpenLake",
    # 2026-12-15 全景扫描新增（GitHub topic/关键词巡检，候选全收录）
    "FareedKhan-dev/kimi-k3-in-c": "KimiK3-in-C",
    "drumih/turbo-fieldfare": "TurboFieldfare",
    "raullenchai/Rapid-MLX": "Rapid-MLX",
    "Covex-Code/covex-neuron": "covex-neuron",
    "youssofal/MTPLX": "MTPLX",
    "wici-ai/inferssd": "InferSSD",
    "nace-ai/kapitsa": "Kapitsa",
    "StayLameBro/backburner": "Backburner",
    "RunanywhereAI/trnrt": "TRNRT",
    "peonist-ai/halogen-flash-server": "Halogen-Flash",
    "peonist-ai/halogen-server": "Halogen",
    "jjang-ai/mlxstudio": "MLX-Studio",
    "warpfront/hipfire": "Hipfire",
    "pegainfer-project/pegainfer": "Pegainfer",
    "Avarok-Cybersecurity/atlas": "Atlas",
    "prabanta-dev/janas": "Janas",
    "zhongkaifu/TensorSharp": "TensorSharp",
    "carloslfu/slotstream": "Slotstream",
    "ekzhang/resin": "Resin",
    "zengxiao-he/tessera": "Tessera",
    "brontoguana/krasis": "Krasis",
    "sfumato-ai/tela": "Tela",
    "sfumato-ai/seppia": "Seppia",
    "enwove/flyx": "Flyx",
    "Veloresearch/kinetic": "Kinetic",
    "justrach/nanoattention": "NanoAttention",
    "tensorfish/squid5090": "Squid5090",
    "landpai/cwick": "Cwick",
    "Zyora-Dev/zse": "ZSE",
    "giannisanni/pulsar": "Pulsar",
    "satellitedown/qwengine": "QWEngine",
    "InferMatrixLab/vllm-rlt": "vLLM-RLT",
    "modelplaneai/modelplane": "ModelPlane",
    "Sandermage/sndr_core_engine": "SNDR",
    # 2026-12-15 全景扫描全收录（topic/关键词巡检 + 主流引擎种子，+228）
    "mlc-ai/web-llm": "web-llm",
    "NVIDIA/TensorRT-LLM": "TensorRT-LLM",
    "gpustack/gpustack": "GPUStack",
    "Michael-A-Kuykendall/shimmy": "shimmy",
    "ModelTC/LightLLM": "LightLLM",
    "PaddlePaddle/FastDeploy": "FastDeploy",
    "thu-pacman/chitu": "chitu",
    "ddalcu/mlx-serve": "mlx-serve",
    "dphnAI/sonar": "sonar",
    "signerlabs/Klee": "Klee",
    "nobodywho-ooo/nobodywho": "NobodyWho",
    "waybarrios/vllm-mlx": "vllm-mlx",
    "xLLM-AI/xllm": "xLLM",
    "Helldez/BigMoeOnEdge": "BigMoeOnEdge",
    "synchopate/llama-modchip": "ModChip",
    "GradientHQ/parallax": "Parallax",
    "tjake/Jlama": "Jlama",
    "jmaczan/tiny-vllm": "tiny-vllm",
    "lmstudio-ai/mlx-engine": "MLX-Engine",
    "RustingStudio/RustingStrata": "RustingStrata",
    "MoonshotAI/checkpoint-engine": "CheckpointEngine",
    "vllm-project/speculators": "Speculators",
    "efeslab/Nanoflow": "Nanoflow",
    "zhihu/ZhiLight": "ZhiLight",
    "mukel/llama3.java": "llama3.java",
    "SharpAI/SwiftLM": "SwiftLM",
    "madroidmaq/mlx-omni-server": "MLX-Omni",
    "ServerlessLLM/ServerlessLLM": "ServerlessLLM",
    "hybridgroup/yzma": "yzma",
    "Nehanth/pooled": "pooled",
    "andrewkchan/yalm": "yalm",
    "Trans-N-ai/swama": "swama",
    "ibrahimcetin/reins": "Reins",
    "SearchSavior/OpenArc": "OpenArc",
    "FMInference/H2O": "H2O",
    "kkokosa/dotLLM": "dotLLM",
    "ome-projects/ome": "OME",
    "localai-org/vllm.cpp": "vllm.cpp",
    "naklecha/simple-llm": "simple-llm",
    "chiennv2000/orthrus": "Orthrus",
    "AI-Hypercomputer/JetStream": "JetStream",
    "xaskasdf/ntransformer": "ntransformer",
    "huawei-csl/MACaQ": "MACaQ",
    "preternatural-explore/mlx-swift-chat": "MLX-Swift-Chat",
    "quantumaikr/quant.cpp": "quant.cpp",
    "facebookresearch/LayerSkip": "LayerSkip",
    "interestingLSY/swiftLLM": "swiftLLM",
    "cubist38/mlx-openai-server": "mlx-openai",
    "Mininglamp-AI/cider": "cider",
    "scouzi1966/maclocal-api": "AFM-API",
    "thushan/olla": "olla",
    "Epistates/pmetal": "pmetal",
    "llamastash/llamastash": "Llamastash",
    "beehive-lab/jitllm": "jitllm",
    "mohitsoni48/TurboLLM": "TurboLLM",
    "alibaba/tair-kvcache": "Tair-KVCache",
    "gpustack/llama-box": "llama-box",
    "OrbitInfra/OrbitKV": "OrbitKV",
    "defilantech/LLMKube": "LLMKube",
    "affifuddin-hazam/ghost-infer": "ghost-infer",
    "modelscope/dash-infer": "DashInfer",
    "pie-project/pie": "Pie",
    "ahtx/kindi": "Kindi",
    "zellige-ai/basinkv": "BasinKV",
    "jjang-ai/jangq": "jangq",
    "Eric-Terminal/ETOS-LLM-Studio": "ETOS",
    "novitalabs/pegaflow": "PegaFlow",
    "psmarter/mini-infer": "mini-infer",
    "bpx03/QEngine": "QEngine",
    "turbo-tan/tqllm": "tqllm",
    "yasakani-dev/yasakani": "yasakani",
    "RamboRogers/mlx-gui": "MLX-GUI",
    "ferrumox/fox": "Fox",
    "tobi/dgx-station-autoresearch": "dgx-rs",
    "surya-koritala/Glyd": "Glyd",
    "truespar/paddock": "Paddock",
    "tuanlda78202/gpt-oss-amd": "gpt-oss-amd",
    "powerserve-project/PowerServe": "PowerServe",
    "GuyOnWifi/vllm-ladder": "vllm-ladder",
    "peva3/SmarterRouter": "SmarterRouter",
    "SJTU-DENG-Lab/Diffulex": "Diffulex",
    "BenChaliah/NVFP4-on-4090-vLLM": "AdaLLM",
    "happyme531/open_rknpu2_lm_infer": "RKNPU-LM",
    "poisonxa16/pxa": "PXQ",
    "infinigence/Semi-PD": "Semi-PD",
    "mikjee/warpdrv": "warpdrv",
    "ai-decentralized/Difflet": "Difflet",
    "Scorp1o117/plinth": "Plinth",
    "Infini-AI-Lab/UMbreLLa": "UMbreLLa",
    "viitrix/vt-transformer": "VT-Transformer",
    "lumia431/photon_infer": "photon_infer",
    "robitec97/gemma3.c": "gemma3.c",
    "shawnshekari/strixite": "strixite",
    "swellweb/reame": "Reame",
    "musicurgy/delta-inference-engine": "DeltaEngine",
    "yunwei37/modelos": "ModelOS",
    "SergiioB/xe-serve": "xe-serve",
    "htobty/ReadyLLM": "ReadyLLM",
    "NEO-MLSys25/NEO": "NEO",
    "gittensor-ai-lab/sparkinfer": "SparkInfer",
    "OnlyTerp/turboquant": "TurboQuant",
    "loxilb-io/loxilb-inference-gateway": "LoxiLB",
    "damanhduc140902/gpt-oss": "gpt-oss-hip",
    "flufy3d/TritFabric": "TritFabric",
    "cglab-public/warpgrid": "warpgrid",
    "gpillon/ignis": "Ignis",
    "jaedync/crucible-strix-halo": "Crucible",
    "PocketOrca/PocketOrca-LLM": "PocketOrca",
    "tinyBigGAMES/VindexLLM": "VindexLLM",
    "gty111/gLLM": "gLLM",
    "antonellof/frink": "frink",
    "TheToughCrane/nano-kvllm": "nano-kvllm",
    "dangxingyu/megakernel-zoo": "megakernel-zoo",
    "prayangshuuu/hummingbird": "hummingbird",
    "itstxl/arcangel": "Arcangel",
    "xcena-dev/maru": "Maru",
    "DA3M0/Cheetah": "Cheetah",
    "PcificLtd/perence": "Perence",
    "0xnyn/tinylm": "tinylm",
    "DRSY/EasyKV": "EasyKV",
    "Quazmoz/InferBridge": "InferBridge",
    "shifulegend/project-zero": "zero-c",
    "zejia-lin/BulletServe": "BulletServe",
    "asher/gmlx": "gmlx",
    "basecompute/superfluid": "Superfluid",
    "lvyufeng/PocketLLM": "PocketLLM",
    "Atlas-Inf/atlas": "AtlasInf",
    "modelship-ai/modelship": "Modelship",
    "James-QiuHaoran/LLM-serving-with-proxy-models": "ProxyServe",
    "Nero7991/llm.vhdl": "llm.vhdl",
    "christopherkarani/EdgeRunner": "EdgeRunner",
    "adamczhang/Brilliance": "Brilliance",
    "Llaminar/llaminar": "Llaminar",
    "helgklaizar/turboquant-mlx": "turboquant-mlx",
    "JINO-ROHIT/tachyon": "tachyon",
    "xigh/herbert-rs": "herbert-rs",
    "skydiscover-ai/jitengine": "jitengine",
    "dexwritescode/neurons": "neurons",
    "maheshvaikri-code/snapllm": "snapllm",
    "timtoole02/NanoCamelid": "NanoCamelid",
    "sauravsingla/MemVanta": "MemVanta",
    "kryptic-sh/infr": "infr",
    "tinjakr/mometal": "mometal",
    "AlphaChat-dotcom/alphallama": "alphallama",
    "hpdss-group/KVServe": "KVServe",
    "ssvgopal/nano-vllm-rs": "nano-vllm-rs",
    "thebasedcapital/ane-infer": "ANE-Infer",
    "omgitsbase/llmash": "llmash",
    "wannaphong/android-hostai": "HostAI",
    "Relaxed-System-Lab/HexGen": "HexGen",
    "G0ldd1/ruby-gfx906": "ruby-gfx906",
    "Cyclenerd/android-llm-server": "Gemma-LiteRT",
    "marzukia/qMLX": "qMLX",
    "defai-digital/ax-engine": "ax-engine",
    "sevywagner/OpenInference": "OpenInference",
    "m0dulo/InferSpore": "InferSpore",
    "aivrar/multi-turboquant": "MultiTurboQuant",
    "2954-ly/shale": "Shale",
    "GatekeeperZA/RKLLM-API-Server": "RKLLM",
    "MerkyorLynn/lynn-engine": "LynnEngine",
    "GoBrrr-ai/mjolnir": "Mjolnir",
    "Lincoln-cn/JAiRouter": "JAiRouter",
    "gavin-d26/CoreLLM": "CoreLLM",
    "otheru-ai/ember": "Ember",
    "maeddesg/vulkanforge": "VulkanForge",
    "zyhector/token-rush": "TokenRush",
    "CerebralCoding/refract": "refract",
    "harshitkhandelwal208/hk": "hk",
    "patilyashvardhan2002-byte/lazy-moe": "lazy-moe",
    "Lexmata/llama-gguf": "llama-gguf",
    "matteo-grella/fucina": "fucina",
    "seuros/MDMA": "MDMA",
    "torinriley/alpaca": "alpaca-swift",
    "CubicLM/CubicLM": "CubicLM",
    "microsoft/glinthawk": "GlintHawk",
    "mxxm-t/llmx": "llmx",
    "Pushkinist/rMLX": "rMLX",
    "Aagam-Bothara/rigtune": "rigtune",
    "lemonade-sdk/ryzenai-server": "RyzenAI-Server",
    "TheApathy/flux-engine": "flux-engine",
    "penta2himajin/qwisp": "qwisp",
    "izmttk/ullm": "ullm",
    "aiha-lab/tangram": "Tangram",
    "thefullctx/bare-engine": "bare-engine",
    "AUXStar/RWKV-Server": "RWKV-Server",
    "intel/inference-toolkit": "Intel-InferTK",
    "microsoft/Zipage": "Zipage",
    "vidaliya/crucible-llm-server": "Crucible-iOS",
    "itsthecsguy/loopy": "loopy",
    "Sys-KU/LMServe": "LMServe",
    "sauravpanda/flarellm": "flarellm",
    "yuuichieguchi/Phollama": "Phollama",
    "Coekjan/CrossPool": "CrossPool",
    "AllenJWZhu/LlamaInfer": "LlamaInfer",
    "mfranzon/pi-infer": "pi-infer",
    "ToddThomson/Mila": "Mila",
    "RedHillsMediaFL/caix": "caix",
    "metaspartan/RAD": "RAD",
    "Intelligent-Microsystems-Lab/SplitZip": "SplitZip",
    "intutic/turing": "turing",
    "avifenesh/memra": "memra",
    "JohnScheuer/mini-llm-inference-engine": "mini-cuda",
    "WorldFlowAI/semblend": "SemBlend",
    "wmik/picolm-server": "PicoLM",
    "hyeons-lab/cera": "cera",
    "DenseAI/DenseCore": "DenseCore",
    "tudor-22/PrismMLX": "PrismMLX",
    "LLMSystems/LLM-Router-Server": "LLM-Router",
    "ManyGlue0/InklingEngine": "InklingEngine",
    "ExQ-AI/ExQServe": "ExQServe",
    "huggingface/text-generation-inference": "TGI",
    "mlc-ai/mlc-llm": "MLC-LLM",
    "nomic-ai/gpt4all": "GPT4All",
    "mozilla-ai/llamafile": "llamafile",
    "mudler/LocalAI": "LocalAI",
    "oobabooga/textgen": "text-gen-webui",
    "OpenNMT/CTranslate2": "CTranslate2",
    "deepspeedai/DeepSpeed-MII": "DeepSpeed-MII",
    "janhq/jan": "Jan",
    "flashinfer-ai/flashinfer": "FlashInfer",
    "deepseek-ai/DeepGEMM": "DeepGEMM",
    "pytorch/executorch": "ExecuTorch",
    "lyogavin/airllm": "AirLLM",
    "jllllll/exllamav2": "ExLlamaV2",
    "TabbyML/tabby": "Tabby",
    "InternLM/lmdeploy": "LMDeploy",
    "LostRuins/koboldcpp": "KoboldCpp",
    "GeeeekExplorer/nano-vllm": "nano-vllm",
    # 2026-12-31 追加(框架图 2.0):A 组 Arc 社区 XPU 引擎(6)+ B 组近月新发布引擎(13)
    "urakozz/intel-arc-inference-server": "Arc-Infer-Srv",
    "marfrit/arcint": "arcint",
    "Red-Weasel/machx-inference-engine": "machx",
    "Jumbomuffin777/XeMaya": "XeMaya",
    "xigh/herbert-vk-q4": "herbert-vk-q4",
    "erfanzar/inferrax": "inferrax",
    "oy-ai/konyok": "konyok",
    "ZackO2o/WenFeng": "WenFeng",
    "ZackO2o/NaiZi": "NaiZi",
    "dialectmaterial/extensa": "extensa",
    "quanliew28/baremetal.llm": "baremetal.llm",
    "alesha-pro/Tundra": "Tundra",
    "AmaLS367/AmaFloat": "AmaFloat",
    "yassinsolim/caldera": "caldera",
    "chenwainuo/qwen4_fast": "qwen4_fast",
    "siriwiz/wizza-engine": "wizza",
    "Mechres/ocak": "ocak",
    "Iturainfra/qix": "qix",
}
OUT = Path(__file__).resolve().parent.parent / "web" / "data" / "frames.json"
# path 字段（2026-12-31 发现步配套）：每仓的「主入库来源模型目录 HF 路径」，
# = models.json 按 org/name 匹配到的条目 path（没对应模型 → 空串）。映射由
# tooling/build_path_map.py 生成提交（新仓入库/映射过期时重跑），CI 只读不查 HF。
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
STALE_DAYS = int(os.environ.get("FRAMES_STALE_DAYS", "3"))     # 末点距今 ≤ 此天数 → 该仓跳过网络
EXTEND_MAX_DAYS = 30                                           # 末点距今 > 此天数 → 退回全量重建尾窗
WORKERS = int(os.environ.get("FRAMES_WORKERS", "6"))           # 网络抓取并发（ThreadPool）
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
    与页面 g30 同款：在 history 点上对 (末点日期−窗口) 线性内插
    （history 点约 2 天一个 → 窗口误差 ±2 天）；窗口早于历史起点则取
    最早点 [created, 0]，即「建仓以来全涨」。中间点为重建口径（±~0.3k），
    增量同为近似值，前端展示按 ≈ 处理。"""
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
    中间点沿用旧 history（重建口径不变）→ delta30/delta90 的窗口内插点不变。"""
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
    ({}, old_cache)，本轮不写 trend 字段（与 wayback 同款容错）。TREND=0 关闭。"""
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
    # 增量默认（旧 FRAMES_RESUME=1 语义并入：OUT 存在即增量，当日末点必落在
    # ≤STALE_DAYS 窗口 → 复用，env 仍接受、等价默认增量）；FRAMES_FULL=1 强制全链
    # （或删 json）。增量不变量放宽为「末点距 generated ≤ max(STALE_DAYS, 抓取日)」。
    full = os.environ.get("FRAMES_FULL") == "1"
    old = {}
    if OUT.exists() and not full:
        try:
            old = json.loads(OUT.read_text())
        except Exception as exc:
            print(f"  读旧 frames.json 失败 → 退回全量: {exc}", file=sys.stderr)
    cache = {e["repo"]: e for e in old.get("repos", []) if e.get("history")}
    if cache:
        print(f"增量模式：复用旧文件 {len(cache)} 仓条目"
              f"（末点 ≤{STALE_DAYS} 天跳过网络 / ≤{EXTEND_MAX_DAYS} 天只补尾窗 / 更早退回全量）")
    trend, trend_cache = trend_map(today, old.get("trend_cache"))
    if trend:
        print(f"trend archive: 近 {TREND_DAYS} 天 {len(trend)} 个仓上过 Trending")

    def reuse(r, short, c):
        """复用旧条目（不发网络），trend 按本轮现值刷新、deltas 照旧 history 重算。"""
        d30, d90 = deltas(c["history"])
        e = {"repo": r, "short": short, "url": c["url"], "stars": c["stars"],
             "created": c["created"], "history": c["history"], "desc": c.get("desc", ""),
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
