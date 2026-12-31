// frames.js — 由 tooling 拆分自旧单页 web/charts.html（glorysdj 2026-12-27 分页面改版）。
// 推理框架图模块（原 s3，自启动 __initFrames）。
/* ============ Tab 3 · 推理框架图：GitHub stars × 时间（data/frames.json）============
   固定色系 14 槽，固定顺序不轮换。前三色（蓝/橙/紫）经 dataviz 校验器明暗双模式
   通过（CVD ΔE≥23）；系列多到 14 后两两 CVD 分离无法保证 ≥8，沿用谱系图同款兜底：
   线尾直接标注 + 图例点击过滤 + 表格视图。
   当前值 = GitHub API 精确；历史 = Wayback 快照精确读数 + star-history 曲线重建补洞。*/
window.__initFrames = async function(onStep){
// 刷新 = 整块重跑：先换新空 svg（旧 hover 监听随旧节点一并废弃），再清空表/洞察容器
['chart-frames-big','chart-frames-mid','chart-frames-small'].forEach(id=>{
  const o = document.getElementById(id); if(!o) return;
  const n = document.createElementNS('http://www.w3.org/2000/svg','svg'); n.id = id;
  o.parentNode.replaceChild(n, o); });
['ftable','finsight','fg-cap','frames-gain','fg-foot'].forEach(id=>{ const e = document.getElementById(id); if(e) e.innerHTML=''; });
const step = (msg,frac)=>{ if(onStep) onStep(msg,frac); };
step('frames.json…',.1);
const COL = ['#3f7fc1','#e08214','#6f5fc4','#d94f4f','#3f9d5c','#c9a227','#2fa39a',
             '#c2579b','#8a6d3b','#b8452e','#5b6ee1','#4fae7f','#7a8f2f','#9a4fd0',
             '#35b0c9','#8a8f98','#e0a040','#0a6ea8','#a3305c',
             '#31936f','#c2410c','#e06b6b'];
const NS = 'http://www.w3.org/2000/svg';
const el = (t,a={}) => { const n=document.createElementNS(NS,t);
  for(const k in a) n.setAttribute(k,a[k]); return n; };
const D = s => Date.parse(s+'T00:00:00Z');
const full = v => v.toLocaleString('en-US');
const lab = v => v>=1000 ? (v/1000)+'k' : v;
const leg = document.getElementById('fr-legend');
let meta;
try { meta = await fetch('data/frames.json',{cache:'no-store'}).then(r=>r.json()); }
catch(e){ leg.textContent = 'frames.json 未生成：先运行 tooling/gen_frames_data.py'; throw e; }
const repos = meta.repos;
const vis = repos.map(()=>true);
// 颜色按固定名单映射（缺库/手动增删不串色）；手动系列从名单尾往后取色
const ORDER = ["vllm-project/vllm","sgl-project/sglang","niko1221/strata","justvugg/colibri",
  "deepseek-ai/deepinfer","flashml-org/freetoken","lightseekorg/tokenspeed","neroued/ninfer",
  "syv-ai/hyperqwen","ashhart/tensorfold","mw00/project-maya","nvidia/hyperflare-inference",
  "futuremls-lab/flashstates","pegainfer-project/kern","ggml-org/llama.cpp","ollama/ollama",
  "nxtlvlyt/b-line","niluthon/xenithium","atomicbot-ai/atomic-chat",
  "ai-dynamo/dynamo","llm-d/llm-d","mit-han-lab/evolvinginfra","simplexai-labs/polystrata",
  "antirez/ds4","incoai/splash","gufo-org/gufo",
  "jundot/omlx","magnitudedev/magnitude","jesdga95/basalt",
  "opensetlabs/openset-llm","luce-org/lucebox","openlake-project/openlake",
  "fareedkhan-dev/kimi-k3-in-c","drumih/turbo-fieldfare","raullenchai/rapid-mlx","covex-code/covex-neuron",
  "youssofal/mtplx","wici-ai/inferssd","nace-ai/kapitsa","staylamebro/backburner","runanywhereai/trnrt",
  "peonist-ai/halogen-flash-server","peonist-ai/halogen-server","jjang-ai/mlxstudio","warpfront/hipfire",
  "pegainfer-project/pegainfer","avarok-cybersecurity/atlas","prabanta-dev/janas","zhongkaifu/tensorsharp",
  "carloslfu/slotstream","ekzhang/resin","zengxiao-he/tessera","brontoguana/krasis","sfumato-ai/tela",
  "sfumato-ai/seppia","enwove/flyx","veloresearch/kinetic","justrach/nanoattention","tensorfish/squid5090",
  "landpai/cwick","zyora-dev/zse","giannisanni/pulsar","satellitedown/qwengine","infermatrixlab/vllm-rlt",
  "modelplaneai/modelplane","sandermage/sndr_core_engine",
  "mlc-ai/web-llm",
  "nvidia/tensorrt-llm",
  "gpustack/gpustack",
  "michael-a-kuykendall/shimmy",
  "modeltc/lightllm",
  "paddlepaddle/fastdeploy",
  "thu-pacman/chitu",
  "ddalcu/mlx-serve",
  "dphnai/sonar",
  "signerlabs/klee",
  "nobodywho-ooo/nobodywho",
  "waybarrios/vllm-mlx",
  "xllm-ai/xllm",
  "helldez/bigmoeonedge",
  "synchopate/llama-modchip",
  "gradienthq/parallax",
  "tjake/jlama",
  "jmaczan/tiny-vllm",
  "lmstudio-ai/mlx-engine",
  "rustingstudio/rustingstrata",
  "moonshotai/checkpoint-engine",
  "vllm-project/speculators",
  "efeslab/nanoflow",
  "zhihu/zhilight",
  "mukel/llama3.java",
  "sharpai/swiftlm",
  "madroidmaq/mlx-omni-server",
  "serverlessllm/serverlessllm",
  "hybridgroup/yzma",
  "nehanth/pooled",
  "andrewkchan/yalm",
  "trans-n-ai/swama",
  "ibrahimcetin/reins",
  "searchsavior/openarc",
  "fminference/h2o",
  "kkokosa/dotllm",
  "ome-projects/ome",
  "localai-org/vllm.cpp",
  "naklecha/simple-llm",
  "chiennv2000/orthrus",
  "ai-hypercomputer/jetstream",
  "xaskasdf/ntransformer",
  "huawei-csl/macaq",
  "preternatural-explore/mlx-swift-chat",
  "quantumaikr/quant.cpp",
  "facebookresearch/layerskip",
  "interestinglsy/swiftllm",
  "cubist38/mlx-openai-server",
  "mininglamp-ai/cider",
  "scouzi1966/maclocal-api",
  "thushan/olla",
  "epistates/pmetal",
  "llamastash/llamastash",
  "beehive-lab/jitllm",
  "mohitsoni48/turbollm",
  "alibaba/tair-kvcache",
  "gpustack/llama-box",
  "orbitinfra/orbitkv",
  "defilantech/llmkube",
  "affifuddin-hazam/ghost-infer",
  "modelscope/dash-infer",
  "pie-project/pie",
  "ahtx/kindi",
  "zellige-ai/basinkv",
  "jjang-ai/jangq",
  "eric-terminal/etos-llm-studio",
  "novitalabs/pegaflow",
  "psmarter/mini-infer",
  "bpx03/qengine",
  "turbo-tan/tqllm",
  "yasakani-dev/yasakani",
  "ramborogers/mlx-gui",
  "ferrumox/fox",
  "tobi/dgx-station-autoresearch",
  "surya-koritala/glyd",
  "truespar/paddock",
  "tuanlda78202/gpt-oss-amd",
  "powerserve-project/powerserve",
  "guyonwifi/vllm-ladder",
  "peva3/smarterrouter",
  "sjtu-deng-lab/diffulex",
  "benchaliah/nvfp4-on-4090-vllm",
  "happyme531/open_rknpu2_lm_infer",
  "poisonxa16/pxa",
  "infinigence/semi-pd",
  "mikjee/warpdrv",
  "ai-decentralized/difflet",
  "scorp1o117/plinth",
  "infini-ai-lab/umbrella",
  "viitrix/vt-transformer",
  "lumia431/photon_infer",
  "robitec97/gemma3.c",
  "shawnshekari/strixite",
  "swellweb/reame",
  "musicurgy/delta-inference-engine",
  "yunwei37/modelos",
  "sergiiob/xe-serve",
  "htobty/readyllm",
  "neo-mlsys25/neo",
  "gittensor-ai-lab/sparkinfer",
  "onlyterp/turboquant",
  "loxilb-io/loxilb-inference-gateway",
  "damanhduc140902/gpt-oss",
  "flufy3d/tritfabric",
  "cglab-public/warpgrid",
  "gpillon/ignis",
  "jaedync/crucible-strix-halo",
  "pocketorca/pocketorca-llm",
  "tinybiggames/vindexllm",
  "gty111/gllm",
  "antonellof/frink",
  "thetoughcrane/nano-kvllm",
  "dangxingyu/megakernel-zoo",
  "prayangshuuu/hummingbird",
  "itstxl/arcangel",
  "xcena-dev/maru",
  "da3m0/cheetah",
  "pcificltd/perence",
  "0xnyn/tinylm",
  "drsy/easykv",
  "quazmoz/inferbridge",
  "shifulegend/project-zero",
  "zejia-lin/bulletserve",
  "asher/gmlx",
  "basecompute/superfluid",
  "lvyufeng/pocketllm",
  "atlas-inf/atlas",
  "modelship-ai/modelship",
  "james-qiuhaoran/llm-serving-with-proxy-models",
  "nero7991/llm.vhdl",
  "christopherkarani/edgerunner",
  "adamczhang/brilliance",
  "llaminar/llaminar",
  "helgklaizar/turboquant-mlx",
  "jino-rohit/tachyon",
  "xigh/herbert-rs",
  "skydiscover-ai/jitengine",
  "dexwritescode/neurons",
  "maheshvaikri-code/snapllm",
  "timtoole02/nanocamelid",
  "sauravsingla/memvanta",
  "kryptic-sh/infr",
  "tinjakr/mometal",
  "alphachat-dotcom/alphallama",
  "hpdss-group/kvserve",
  "ssvgopal/nano-vllm-rs",
  "thebasedcapital/ane-infer",
  "omgitsbase/llmash",
  "wannaphong/android-hostai",
  "relaxed-system-lab/hexgen",
  "g0ldd1/ruby-gfx906",
  "cyclenerd/android-llm-server",
  "marzukia/qmlx",
  "defai-digital/ax-engine",
  "sevywagner/openinference",
  "m0dulo/inferspore",
  "aivrar/multi-turboquant",
  "2954-ly/shale",
  "gatekeeperza/rkllm-api-server",
  "merkyorlynn/lynn-engine",
  "gobrrr-ai/mjolnir",
  "lincoln-cn/jairouter",
  "gavin-d26/corellm",
  "otheru-ai/ember",
  "maeddesg/vulkanforge",
  "zyhector/token-rush",
  "cerebralcoding/refract",
  "harshitkhandelwal208/hk",
  "patilyashvardhan2002-byte/lazy-moe",
  "lexmata/llama-gguf",
  "matteo-grella/fucina",
  "seuros/mdma",
  "torinriley/alpaca",
  "cubiclm/cubiclm",
  "microsoft/glinthawk",
  "mxxm-t/llmx",
  "pushkinist/rmlx",
  "aagam-bothara/rigtune",
  "lemonade-sdk/ryzenai-server",
  "theapathy/flux-engine",
  "penta2himajin/qwisp",
  "izmttk/ullm",
  "aiha-lab/tangram",
  "thefullctx/bare-engine",
  "auxstar/rwkv-server",
  "intel/inference-toolkit",
  "microsoft/zipage",
  "vidaliya/crucible-llm-server",
  "itsthecsguy/loopy",
  "sys-ku/lmserve",
  "sauravpanda/flarellm",
  "yuuichieguchi/phollama",
  "coekjan/crosspool",
  "allenjwzhu/llamainfer",
  "mfranzon/pi-infer",
  "toddthomson/mila",
  "redhillsmediafl/caix",
  "metaspartan/rad",
  "intelligent-microsystems-lab/splitzip",
  "intutic/turing",
  "avifenesh/memra",
  "johnscheuer/mini-llm-inference-engine",
  "worldflowai/semblend",
  "wmik/picolm-server",
  "hyeons-lab/cera",
  "denseai/densecore",
  "tudor-22/prismmlx",
  "llmsystems/llm-router-server",
  "manyglue0/inklingengine",
  "exq-ai/exqserve",
  "huggingface/text-generation-inference",
  "mlc-ai/mlc-llm",
  "nomic-ai/gpt4all",
  "mozilla-ai/llamafile",
  "mudler/localai",
  "oobabooga/textgen",
  "opennmt/ctranslate2",
  "deepspeedai/deepspeed-mii",
  "janhq/jan",
  "flashinfer-ai/flashinfer",
  "deepseek-ai/deepgemm",
  "pytorch/executorch",
  "lyogavin/airllm",
  "jllllll/exllamav2",
  "tabbyml/tabby",
  "internlm/lmdeploy",
  "lostruins/koboldcpp",
  "geeeekexplorer/nano-vllm"
];
let manualCi = ORDER.length;
repos.forEach(r=>{ const ix = ORDER.indexOf(r.repo.toLowerCase()); r.ci = ix>=0 ? ix : manualCi++; });

// ---- geometry: x 轴照谱系图坐标 —— 2026 以前按年分段，2026 按季度分段 ----
// 宽度自适应（glorysdj 2026-12-12）：segT = (容器宽 − L − R)/7，与 Tab1 同一公式，
// 与谱系图永远同宽：动态公式 + 同一保底总宽 1720（两边 L+R 不同也同宽），不再有"固定常数要两处同步"的坑（已知坑 6 已消）。
// 推理框架图保留右侧纵坐标（glorysdj 2026-12-12："框架图保留此修改，谱系图放弃"）；窗口比 1720 窄走 .framewrap 横向滚动。
const L=50, R=270, T=18, BOT=34;
// R=270 = 右侧纵坐标刻度列（~40）+「名字 + 当前 stars」列；曲线都在"今天"收尾，右侧留足
// yr0 下限钉 2023：与 Tab1 谱系图同窗（那里写死 2023），保证年段恒 7、seg=(max(1720,avail)−L−R)/7、六图同宽。
// 294 仓全景里有 7 个 2019–2022 创建的仓（CTranslate2/text-gen-webui/TGI…），早于 2023 的曲线段由 clipPath 裁掉。
const yr0 = Math.max(2023, Math.min(2025, new Date(Math.min(...repos.map(r=>D(r.created)))).getUTCFullYear()));
let segT, segQ, spanX;
function setSeg(){
  segT = segQ = (Math.max(1720, hangshiAvail()) - L - R)/7;   // 保底总宽 1720，与 Tab1 同一下限
  spanX = (2026-yr0)*segT + 4*segQ;
}
setSeg();
const x = t => {
  const yy = new Date(t).getUTCFullYear();
  if(yy < 2026){ const a=D(yy+'-01-01'), b=D((yy+1)+'-01-01');
    return L + (yy-yr0)*segT + (t-a)/(b-a)*segT; }
  const a=D('2026-01-01'), b=D('2027-01-01');
  return L + (2026-yr0)*segT + Math.max(0,Math.min(1,(t-a)/(b-a)))*4*segQ;
};
const tOf = px => {
  const s = px - L, yearly = (2026-yr0)*segT;
  if(s < yearly){ const yy = yr0 + Math.floor(s/segT);
    const a=D(yy+'-01-01'), b=D((yy+1)+'-01-01');
    return a + (s-(yy-yr0)*segT)/segT*(b-a); }
  const a=D('2026-01-01'), b=D('2027-01-01');
  return a + Math.min(1,(s-yearly)/(4*segQ))*(b-a);
};
// ---- 拆三张图：≥10k ⭐ 每 20k 一档 / 2k–10k ⭐ 每 1k 一档 / <2k ⭐ 每 500 一档（glorysdj 2026-12-15：<2k 单独拆一张）；x 轴共用谱系图坐标，纵轴随系列增减重算 ----
const HB=58;   // 一档的高度（两图共用）
function xGrid(svg, plotH){
  for(let yy=yr0; yy<=2025; yy++){
    const gx = x(D(yy+'-01-01'));
    svg.appendChild(el('line',{x1:gx,y1:T-6,x2:gx,y2:T+plotH+6,stroke:'var(--grid)'}));
    const tx = el('text',{x:gx, y:T+plotH+20, 'text-anchor':'middle', class:'tick'});
    tx.textContent = String(yy%100); svg.appendChild(tx);
  }
  for(let q=0; q<4; q++){
    const gx = x(D('2026-'+String(q*3+1).padStart(2,'0')+'-01'));
    svg.appendChild(el('line',{x1:gx,y1:T-6,x2:gx,y2:T+plotH+6,stroke:'var(--grid)'}));
    const tx = el('text',{x:gx, y:T+plotH+20, 'text-anchor':'middle', class:'tick'});
    tx.textContent = '26Q'+(q+1); svg.appendChild(tx);
  }
  const gx27 = x(D('2027-01-01'));
  svg.appendChild(el('line',{x1:gx27,y1:T-6,x2:gx27,y2:T+plotH+6,stroke:'var(--grid)'}));
  const t27 = el('text',{x:gx27, y:T+plotH+20, 'text-anchor':'middle', class:'tick'});
  t27.textContent = '27'; svg.appendChild(t27);
}
let onLabelHover = null;   // 线尾标签 hover → 外层全局联动（makeChart 之后接线）
function makeChart(svgId, lo, hi, step, keep = ()=>true){
  const svg = document.getElementById(svgId);
  const inG = r => r.stars >= lo && r.stars < hi && keep(r);   // 纵轴仍从 0 锚定，低档位区间只是不收更小的仓
  const members = () => repos.map((r,i)=>({r,i})).filter(o=>inG(o.r));
  let top=0, plotH=0, W=0, H=0, stepH=HB;
  function yscale(){
    const ms = members();
    const maxS = ms.length ? Math.max(...ms.map(o=>o.r.stars)) : step;
    top = 0; while(top <= maxS) top += step;
    // 线尾标签避让需要 17px/条：系列多时自动拉高一档高度，保证标签零重叠（全景扫描扩容后小图必需）
    const nVis = ms.filter(o=>vis[o.i]).length;
    stepH = Math.max(HB, (nVis*17+12)/(top/step));
    plotH = top/step*stepH;
    W = L+spanX+R; H = T+plotH+BOT;
    svg.setAttribute('width',W); svg.setAttribute('height',H);
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  }
  const y = v => { v = Math.max(0, Math.min(v, top));
    return T + plotH - v/step*stepH; };
  const cross = el('line',{y1:T,y2:T,stroke:'var(--text-secondary)','stroke-width':1,
    'stroke-dasharray':'3 3', visibility:'hidden'});
  let dots = [];
  function draw(){
    svg.innerHTML='';
    cross.setAttribute('y2', T+plotH);
    xGrid(svg, plotH);
    for(let v=0; v<=top; v+=step){
      const gy=y(v);
      svg.appendChild(el('line',{x1:L,y1:gy,x2:L+spanX,y2:gy,stroke:'var(--grid)'}));
      const ty = el('text',{x:L-8, y:gy+4, 'text-anchor':'end', class:'tick'});
      ty.textContent = v? lab(v) : '0'; svg.appendChild(ty);
      const tyr = el('text',{x:L+spanX+8, y:gy+4, 'text-anchor':'start', class:'tick'});   // 右侧纵坐标镜像
      tyr.textContent = v? lab(v) : '0'; svg.appendChild(tyr);
    }
    svg.appendChild(el('line',{x1:L,y1:T+plotH,x2:L+spanX,y2:T+plotH,stroke:'var(--axis)'}));
    svg.appendChild(el('line',{x1:L,y1:T,x2:L,y2:T+plotH,stroke:'var(--axis)'}));
    svg.appendChild(el('line',{x1:L+spanX,y1:T,x2:L+spanX,y2:T+plotH,stroke:'var(--axis)'}));   // 右轴
    dots = [];
    // 绘图区裁剪：2023 前创建的仓（yr0 钉 2023）曲线左段不越过 y 轴画到刻度列上
    const defs = el('defs');
    const cp = el('clipPath',{id:svgId+'-clip'});
    cp.appendChild(el('rect',{x:L, y:T, width:spanX, height:plotH}));
    defs.appendChild(cp); svg.appendChild(defs);
    members().forEach(({r,i})=>{
      if(!vis[i]) return;
      const c = COL[r.ci%COL.length];
      const d = r.history.map((p,j)=>(j?'L':'M')+x(D(p[0])).toFixed(1)+' '+y(p[1]).toFixed(1)).join('');
      const attrs = {d, fill:'none', stroke:c, 'stroke-width':2,
        'stroke-linejoin':'round','stroke-linecap':'round',
        'clip-path':`url(#${svgId}-clip)`};
      if(r.user) attrs['stroke-dasharray'] = '7 4';   // 手动加的系列：虚线，撞色也能分辨
      attrs['data-s'] = i;                            // hover 联动：元素按系列下标可寻
      svg.appendChild(el('path',attrs));
      const last = r.history[r.history.length-1];
      svg.appendChild(el('circle',{cx:x(D(last[0])), cy:y(last[1]), r:3.5, fill:c,
        stroke:'var(--surface-1)','stroke-width':2,'data-s':i}));
      const dt = el('circle',{r:3.5, fill:c, stroke:'var(--surface-1)','stroke-width':2,
        visibility:'hidden','data-s':i});
      dots.push({i, el:dt}); svg.appendChild(dt);
    });
    // 线尾直接标注：贴着各自端点，间距 17px 不挤；被挪位的用同色引导线连回线端点
    const ends = members().filter(o=>vis[o.i])
      .map(o=>({r:o.r,i:o.i,c:COL[o.r.ci%COL.length],y:y(o.r.stars)}))
      .sort((a,b)=>a.y-b.y);
    for(let i=1;i<ends.length;i++)
      if(ends[i].y < ends[i-1].y+17) ends[i].y = ends[i-1].y+17;
    // 溢出时只在局部簇内向上顶（从底部回扫），不整体平移——否则顶端标签会被拖离自己的线
    // 允许最底部标签探入 x 轴标签上方的空隙，贴着 0 线附近的端点
    const bot = T+plotH+7;
    for(let i=ends.length-1;i>=0;i--){
      if(i===ends.length-1){ if(ends[i].y > bot) ends[i].y = bot; }
      else if(ends[i].y > ends[i+1].y-17) ends[i].y = ends[i+1].y-17;
      if(ends[i].y < T+4) ends[i].y = T+4;
    }
    ends.forEach(e=>{
      const ye = y(e.r.stars);
      // 标注列钉死在右侧纵坐标刻度列（~40 宽）之后：曲线收在"今天"不在右缘，跟端点走会撞进刻度列
      const xe = x(D(e.r.history[e.r.history.length-1][0]));
      const xl = L+spanX+56;
      if(Math.abs(e.y - ye) > 4)
        svg.appendChild(el('line',{x1:xe+3, y1:ye, x2:xl-4, y2:e.y, stroke:e.c,
          'stroke-width':1.2, opacity:.8,'data-s':e.i}));
      const t1 = el('text',{x:xl, y:e.y+4, class:'flab', 'font-size':'11.5px','data-s':e.i});
      t1.textContent = e.r.short;
      const tv = el('tspan',{class:'flab2', dx:4});
      tv.textContent = full(e.r.stars);   // 曲线最后一个点 = 当前 stars（GitHub API 精确值）
      t1.appendChild(tv); svg.appendChild(t1);
    });
    svg.appendChild(cross);
    applyHl();
  }
  // hover 联动状态：hl = repos 下标；每次 draw() 重建元素后重新贴 .hl
  let hl = null;
  function applyHl(){
    svg.classList.toggle('hl-on', hl!==null);
    svg.querySelectorAll('[data-s]').forEach(n=>
      n.classList.toggle('hl', hl!==null && n.getAttribute('data-s')===String(hl)));
  }
  // hover：crosshair + tooltip（只列本图可见系列，按 stars 降序）
  svg.addEventListener('mousemove', ev=>{
    const bb = svg.getBoundingClientRect();
    const px = (ev.clientX-bb.left)*(W/bb.width);
    if(px<L || px>L+spanX){ hide(); return; }
    const t = tOf(px);
    const day = new Date(t).toISOString().slice(0,10);
    cross.setAttribute('x1',px); cross.setAttribute('x2',px);
    cross.setAttribute('visibility','visible');
    dots.forEach(d=>{
      d.el.setAttribute('cx',px); d.el.setAttribute('cy',y(starsAt(repos[d.i].history,t)));
      d.el.setAttribute('visibility','visible');
    });
    const rows = members().map(o=>({r:o.r,s:starsAt(o.r.history,t)}))
      .filter(o=>vis[o.i]).sort((a,b)=>b.s-a.s);
    tip.innerHTML = '<b>'+day+'</b>' + rows.map(o=>
      `<div class="row"><span class="mark dot" style="width:10px;height:10px;background:${COL[o.r.ci%COL.length]}"></span>${o.r.short} ≈ ${full(Math.round(o.s/10)*10)} ⭐</div>`).join('');
    tip.style.display='block';
    tip.style.left = Math.min(ev.clientX+14, innerWidth-260)+'px';
    tip.style.top = Math.min(ev.clientY+14, innerHeight-320)+'px';
  });
  svg.addEventListener('mouseleave', hide);
  yscale();
  // 直接 hover 图上某条线的线尾标签：也触发全局联动（由外层 setHl 决定高亮哪条）
  svg.addEventListener('mouseover', ev=>{
    if(!onLabelHover) return;
    const s = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-s');
    onLabelHover((s===null || s===undefined) ? null : +s);   // 移到空白处即取消高亮
  });
  return { yscale, draw,
    setHl(v){ hl = v; applyHl(); },
    hide(){ cross.setAttribute('visibility','hidden');
      dots.forEach(d=>d.el.setAttribute('visibility','hidden')); } };
}
// <1k ⭐ 小仓上小图门槛（glorysdj 2026-12-15）：只画「与 Intel/Arc 有关」或「近 30 天涨星 ≥100（上升特别快）」的；
// ≥1k 照旧全画，访客手动加的系列照画（临时仓必须看得见）。被挡的小仓只留在下方表格。
// INTEL_ARC 集合 = 逐仓核对 GitHub description/topics/README 后人工圈定：
//   Arc Pro/Battlemage/SYCL 引擎、OpenVINO / Intel 官方、Intel Core Ultra NPU 调度；
//   只提 "x86 / Intel Mac / intelligent" 之类不算相关，不进集合。
const INTEL_ARC = new Set([
  "niluthon/xenithium","nxtlvlyt/b-line","sergiioib/xe-serve","itstxl/arcangel","ahtx/kindi",
  "searchsavior/openarc","quazmoz/inferbridge","intel/inference-toolkit",
  "prabanta-dev/janas"]);
const FAST30 = 100;   // 近30天涨星阈值：全景扫描后 <1k 仓 g30 rank20=108、rank21=92，100 正好卡"特别快"一档
// d30/d90 口径：优先用 frames.json 的 delta30/delta90 字段（数据侧回填）；字段缺席时由 history 现算
// —— 末点 stars − 约 30/90 天前那一点的 stars（history 不足窗口时自动退到最早点）。
const lastT = r => D(r.history[r.history.length-1][0]);
const g30 = r => Number.isFinite(r.delta30) ? r.delta30 : r.stars - starsAt(r.history, lastT(r) - 30*864e5);
const g90 = r => Number.isFinite(r.delta90) ? r.delta90 : r.stars - starsAt(r.history, lastT(r) - 90*864e5);
const smallKeep = r => r.stars >= 1000 || r.user
  || INTEL_ARC.has(r.repo.toLowerCase()) || g30(r) >= FAST30;
const cBig = makeChart('chart-frames-big', 10000, Infinity, 20000);
const cMid = makeChart('chart-frames-mid', 2000, 10000, 1000);
const cSmall = makeChart('chart-frames-small', 0, 2000, 500, smallKeep);
function drawAll(){ cBig.yscale(); cMid.yscale(); cSmall.yscale(); cBig.draw(); cMid.draw(); cSmall.draw(); drawGain(); }
// 容器宽度变了 → 重算 seg 重画（防抖 200ms）。tab 隐藏时探针退回页面几何推导，切回来宽度也已对
let rzT2; const rzH = ()=>{ clearTimeout(rzT2); rzT2=setTimeout(()=>{ setSeg(); drawAll(); },200); };
if(window.__rzFoff) window.__rzFoff(); addEventListener('resize',rzH); window.__rzFoff = ()=>removeEventListener('resize',rzH);

// ---- hover 联动：表格行 / chip / 线尾标签 → 三张图只突出这条曲线 ----
function setHl(i){
  cBig.setHl(i); cMid.setHl(i); cSmall.setHl(i); gainHl(i);
  document.querySelectorAll('#tab-frames .frchip').forEach(b=>b.classList.toggle('hl', i!==null && b.dataset.i===String(i)));
  document.querySelectorAll('#ftable tr[data-i]').forEach(tr=>tr.classList.toggle('hl', i!==null && tr.dataset.i===String(i)));
}
onLabelHover = setHl;

// ---- legend chips: 点击过滤 ----
const note = document.createElement('span');
note.textContent = '点图例过滤 · 当前值 = GitHub API 精确 · 历史 = Wayback 快照 + star-history 重建（中间点 ≈）· <1k ⭐ 小仓只画 Intel/Arc 相关或近30天涨星≥100 的（其余见下方表格）· 手动添加存本浏览器 · 刷新于 '+meta.generated.slice(0,10);
leg.innerHTML=''; leg.appendChild(note);
function makeChip(i){
  const r = repos[i];
  const b = document.createElement('button');
  b.className = 'frchip'+(r.user?' user':'');
  b.innerHTML = `<span class="mark dot" style="width:10px;height:10px;background:${COL[r.ci%COL.length]}"></span>${r.short} ${full(r.stars)}`;
  b.dataset.i = i;
  b.onclick = ()=>{ vis[i] = !vis[i]; b.classList.toggle('off', !vis[i]); hide(); drawAll(); };
  b.onmouseenter = ()=>setHl(i);
  b.onmouseleave = ()=>setHl(null);
  leg.insertBefore(b, note);
}
// 图例只给「至少画进一张图」的仓（<1k 被门槛挡掉的不上图例，表格里仍全量可查）
repos.forEach((r,i)=>{ if(r.stars>=2000 || smallKeep(r)) makeChip(i); });

// ---- hover: crosshair + tooltip（显示中的系列按 stars 降序）----
const tip = document.getElementById('ftip');
function starsAt(h, t){
  if(t <= D(h[0][0])) return h[0][1];
  if(t >= D(h[h.length-1][0])) return h[h.length-1][1];
  let lo=0, hi=h.length-1;
  while(hi-lo>1){ const m=(lo+hi)>>1; (D(h[m][0])<=t)?lo=m:hi=m; }
  const t0=D(h[lo][0]), t1=D(h[hi][0]);
  return h[lo][1] + (t-t0)/(t1-t0)*(h[hi][1]-h[lo][1]);
}
function hide(){ tip.style.display='none'; cBig.hide(); cMid.hide(); cSmall.hide(); }

// ---- 表格视图：当前 ⭐ + 四栏元数据（data/frames_meta.json，手工采集自各仓 README 明文）----
const KIND = {engine:'推理引擎', client:'本地客户端', orchestrator:'编排调度',
              research:'研究原型', toolkit:'kernel 库', platform:'推理平台', storage:'存储底座'};
let FMETA = {}, FMETA_GEN = '';
step('frames_meta.json…',.45);
try {
  const fm = await fetch('data/frames_meta.json',{cache:'no-store'}).then(r=>r.json());
  FMETA_GEN = fm.generated || '';
  fm.meta.forEach(m=>{ FMETA[m.repo.toLowerCase()] = m; });
} catch(e){ /* 元数据文件缺失：表格只出 ⭐ 与创建，四栏留 ? */ }

// ---- 近三个月涨星榜（glorysdj 2026-12-31：替换原「总览」圆点图）----
// 每行一仓、按 90 天涨星（delta90）降序：行首 = short 名（沿用类别配色 COL[ci]，与三张折线同色），
// 条长 ∝ delta90，条尾直接标注 +N（千分位，视觉主体），名后小字 = 当前 ⭐ 总数 · 近30天涨星。
// 徽章：🆕 = 仓创建 ≤90 天（相对数据末日）；🔥 = 上过 GitHub Trend——数据有 trend 字段就用字段，
// 缺席时用近似口径「近 30 天涨星 ≥500」（caption 注明近似）。
// 范围 = 全部仓按 delta90 降序（含手动系列）；默认 Top 40 +「展开全部」；90 天涨星 ≤0 收成一行的「无增长」组。
// hover 复用 #ftip（简介 + 迷你 star 趋势 sparkline，沿用原气泡图 tooltip 逻辑）；点行 → 滚到下方表格对应行。
let gainOpen = false, gainHlCur = null;
const TOPN = 40, FIRE30 = 500;
const isNew90 = r => lastT(r) - D(r.created) <= 90*864e5;
const HAS_TREND = repos.some(r => 'trend' in r);
const trendOn = r => 'trend' in r ? !!r.trend : g30(r) >= FIRE30;
function gainHl(i){ gainHlCur = i;
  document.querySelectorAll('#frames-gain .fg-row').forEach(n=>
    n.classList.toggle('hl', i!==null && n.dataset.i===String(i)));
}
function gainSpark(hist,color){
  const w=250, h=42, xs=hist.map(p=>D(p[0])), ys=hist.map(p=>p[1]);
  const x0=xs[0], x1=xs[xs.length-1]||x0+1, ym=Math.max(1,Math.max(...ys));
  const N=Math.max(2,Math.min(90,hist.length)), pts=[];
  for(let j=0;j<N;j++){ const k=Math.round(j*(hist.length-1)/(N-1));
    pts.push(((xs[k]-x0)/(x1-x0)*w).toFixed(1)+','+(h-2-(ys[k]/ym)*(h-6)).toFixed(1)); }
  return '<svg width="'+w+'" height="'+h+'" style="display:block;margin-top:5px">'
    +'<polygon points="0,'+h+' '+pts.join(' ')+' '+w+','+h+'" fill="'+color+'" opacity=".14"/>'
    +'<polyline points="'+pts.join(' ')+'" fill="none" stroke="'+color+'" stroke-width="1.6"/></svg>';
}
function gainTip(i,ev){
  const r = repos[i], m = FMETA[(r.repo||'').toLowerCase()], c = COL[r.ci%COL.length];
  const kind = r.user ? '手动系列' : (m && KIND[m.kind]) ? KIND[m.kind] : '未分类';
  let d = (r.desc||'').trim();
  if(!d && m){ const cd = Array.isArray(m.core_design)?m.core_design.join(' '):String(m.core_design||'');
    d = cd.split(/[。.！!]/)[0].trim(); }
  d = d ? esc(d.length>220 ? d.slice(0,220)+'…' : d) : '<span class="fq">?</span>';
  const g = Math.round(g30(r)), g9 = Math.round(g90(r));
  tip.innerHTML = '<b>'+esc(r.short)+'</b> <a href="'+r.url+'" target="_blank">'+esc(r.repo)+'</a>'
    +'<div class="row"><span class="mark dot" style="width:10px;height:10px;background:'+c+'"></span>'
    +kind+' · 创建 '+r.created+' · 当前 '+full(r.stars)+' ⭐ · 近30天 '+(g>=0?'+':'')+full(g)
    +' · 近90天 '+(g9>=0?'+':'')+full(g9)+'</div>'
    +'<div class="row">'+d+'</div>'+gainSpark(r.history,c)
    +'<div class="row">star 史：创建 → 现在（中间点 ≈ 重建口径，同折线图）</div>';
  tip.style.display='block';
  tip.style.left = Math.min(ev.clientX+14, innerWidth-320)+'px';
  tip.style.top = Math.min(ev.clientY+14, innerHeight-320)+'px';
}
function drawGain(){
  const box = document.getElementById('frames-gain'); if(!box) return;
  const foot = document.getElementById('fg-foot'), cap = document.getElementById('fg-cap');
  const all = repos.map((r,i)=>({r,i,g:Math.round(g90(r)),d30:Math.round(g30(r))}))
    .sort((a,b)=>b.g-a.g || String(a.r.short).localeCompare(String(b.r.short)));
  const grow = all.filter(o=>o.g>0), flat = all.length-grow.length;
  const maxG = grow.length ? grow[0].g : 1;
  if(cap) cap.innerHTML = '近三个月推理框架涨星榜 · 行 = 仓按 90 天涨星降序 · 条长 ∝ 90 天涨星（末点 − 约 90 天前；history 不足窗口用最早点）· '
    + '涨星仓 '+grow.length+' 个，默认显示 Top '+TOPN+' · 🆕 = 仓创建 ≤90 天 · 🔥 = 上过 GitHub Trend'
    + (HAS_TREND ? '（数据 trend 字段）' : '（近似口径：近 30 天涨星 ≥'+FIRE30+'，数据暂无 trend 字段）')
    + ' · hover = 简介 + 迷你 star 趋势 · 点行 = 跳到下方表格对应行';
  const view = gainOpen ? grow : grow.slice(0,TOPN);
  box.innerHTML = view.map(o=>{
    const c = COL[o.r.ci%COL.length];
    const w = Math.max(1.2, o.g/maxG*100);   // 最小 1.2%：保证 Top 尾段小涨星也有可见条
    return '<div class="fg-row" data-i="'+o.i+'">'
      + '<div class="fg-name"><span class="fg-dot" style="background:'+c+'"></span><b>'+esc(o.r.short)+'</b>'
      + (isNew90(o.r) ? '<span class="fg-badge" title="仓创建 ≤90 天（近三个月新出现）">🆕</span>' : '')
      + (trendOn(o.r) ? '<span class="fg-badge" title="上过 GitHub Trend'+(HAS_TREND?'':'（近似：近 30 天涨星 ≥'+FIRE30+'）')+'">🔥</span>' : '')
      + '<span class="fg-meta">⭐ '+full(o.r.stars)+' · 近30 '+(o.d30>=0?'+':'')+full(o.d30)+'</span></div>'
      + '<div class="fg-track"><span class="fg-bar" style="width:'+w.toFixed(2)+'%;background:'+c+'"></span>'
      + '<span class="fg-gain" data-w="'+w.toFixed(2)+'" style="left:calc('+w.toFixed(2)+'% + 5px)">+'+full(o.g)+'</span></div>'
      + '</div>';
  }).join('');
  // 条尾 +N 防溢出：标签会探出条区右缘的（长条）改放条内末端右对齐（白字 + 阴影）
  const tk = box.querySelector('.fg-track');
  if(tk && tk.clientWidth > 0){
    const tw = tk.clientWidth;
    box.querySelectorAll('.fg-gain').forEach(lab=>{
      const w = parseFloat(lab.dataset.w);
      if(w + (lab.offsetWidth+6)/tw*100 > 100){
        lab.classList.add('in'); lab.style.left = 'calc('+w+'% - 5px)';
      }
    });
  }
  if(foot){
    foot.innerHTML = '<button class="fg-btn">'+(gainOpen ? '收起 · 只看 Top '+TOPN
      : '展开全部涨星仓 · 共 '+grow.length+' 个（另有 '+flat+' 仓无增长）')+'</button>'
      + (flat ? '<span class="fg-zero">'+flat+' 仓 90 天无增长（涨星 ≤0，含重建口径噪声负值）</span>' : '');
    const btn = foot.querySelector('.fg-btn');
    if(btn) btn.onclick = ()=>{ gainOpen = !gainOpen; drawGain(); };
  }
  // 行交互（on* 属性赋值：重跑 init/重绘不会叠挂监听）
  box.onclick = ev=>{ const row = ev.target.closest && ev.target.closest('.fg-row');
    if(row) fgJump(+row.dataset.i); };
  box.onmouseover = ev=>{
    const row = ev.target.closest && ev.target.closest('.fg-row');
    if(!row){ setHl(null); hide(); return; }
    setHl(+row.dataset.i); gainTip(+row.dataset.i, ev); };
  box.onmousemove = ev=>{
    if(tip.style.display==='block'){
      tip.style.left = Math.min(ev.clientX+14, innerWidth-320)+'px';
      tip.style.top = Math.min(ev.clientY+14, innerHeight-320)+'px'; } };
  box.onmouseleave = ()=>{ setHl(null); hide(); };
  gainHl(gainHlCur);
}
function fgJump(i){
  const tr = document.querySelector('#ftable tr[data-i="'+i+'"]'); if(!tr) return;
  const det = tr.closest('details'); if(det && !det.open) det.open = true;
  tr.scrollIntoView({behavior:'smooth',block:'center'});
  tr.classList.remove('fg-flash'); void tr.offsetWidth; tr.classList.add('fg-flash');
}
const esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// ? 一律显式标出（README 未明文就不猜），数组里带 ? 的条目也标出
const cell = v => {
  const parts = (Array.isArray(v) ? v : [v]).map(x=>String(x));
  if(parts.length===1 && (parts[0]==='?'||parts[0]==='')) return '<span class="fq">?</span>';
  return parts.map(p=> p==='?' ? '<span class="fq">?（未明文）</span>' : esc(p))
              .join('<span class="fq"> · </span>');
};
function renderTable(){
  const box = document.getElementById('ftable'); box.innerHTML='';
  const t = document.createElement('table');
  t.innerHTML = '<tr><th>框架</th><th>类别</th><th>创建</th><th>当前 ⭐</th>'+
    '<th>硬件平台</th><th>来源</th><th>支持模型</th><th>核心设计</th></tr>' +
    // 只对表格排序（不动 repos 本体：曲线 dots 与图例 vis 都按下标绑定，重排会串色）
    repos.slice().sort((a,b)=>b.stars-a.stars).map(r=>{
      const m = FMETA[r.repo.toLowerCase()];
      const kind = m && KIND[m.kind] ? `<span class="frkind">${KIND[m.kind]}</span>` : '<span class="fq">?</span>';
      return `<tr data-i="${repos.indexOf(r)}"><td><span class="mark dot" style="width:10px;height:10px;background:${COL[r.ci%COL.length]}"></span><a href="${r.url}" target="_blank">${esc(r.short)}</a>${r.user?'（手动）':''}</td>`+
        `<td>${kind}</td><td class="num">${r.created}</td><td class="num">${full(r.stars)}</td>`+
        `<td>${cell(m?m.hardware:'?')}</td><td>${cell(m?m.origin:'?')}</td>`+
        `<td>${cell(m?m.models:'?')}</td><td>${cell(m?m.core_design:'?')}</td></tr>`;
    }).join('');
  box.appendChild(t);
  t.addEventListener('mouseover', ev=>{
    const tr = ev.target && ev.target.closest && ev.target.closest('tr[data-i]');
    if(tr) setHl(+tr.dataset.i);
  });
  t.addEventListener('mouseleave', ()=>setHl(null));
  const note = document.createElement('div');
  note.className = 'frnote';
  note.innerHTML = '四栏只取各仓 README 明文，<span class="fq">?</span> = 未明文 · 原文引证见 <code>web/data/frames_meta.json</code> 的 evidence（抓取于 '+
    (FMETA_GEN? FMETA_GEN.slice(0,10) : '未生成')+'）· 按当前 ⭐ 降序 · hover 行或 chip 高亮对应曲线';
  box.appendChild(note);
}
// 注意：不要在这里 sort(repos) —— chip / vis[] / 曲线系列都按 frames.json 原顺序编号，
// 就地排序会让它们错位（曾出现 hover Basalt 高亮 Kern、点掉 Basalt 却隐掉别的曲线）。
// 表格要按 ⭐ 降序，用 renderTable 里的 repos.slice().sort()。
renderTable();

// ---- insights：流行思路 + 值得关注（glorysdj 2026-12-15 要求加）----
// 诚实口径：卡片结论不凭记忆——每条正则打在 frames_meta.json 的明文栏上（blob = hardware+core_design / hw = 只看 hardware），
// 命中数页内实时算（随每日 CI 刷新不腐）；例证仓必须同样命中该正则，不命中自动不显示。
// 值得关注榜 = frames.json 全仓按 g30()（近30天涨星，与小图门槛 FAST30 同一函数）降序 top10，排除手动系列；
// 理由列直接引 meta 核心设计栏第一句，不另编。
const INS_FAMS = {nvidia:/cuda|nvidia|geforce|tesla|jetson|h100|h200|a100|blackwell|rtx/i,
  amd:/rocm|vulkan|gfx|amd|radeon|instinct/i, intel:/arc|xeon|openvino|sycl|intel|oneapi|gaudi/i,
  apple:/\bmlx\b|metal|\bane\b|apple|mps|coreml|\bnax\b/i, cpu:/\bcpu\b/i, npu:/\bnpu\b/i,
  mobile:/android|ios|端侧|手机/i};
const INS_TRENDS = [
 {t:'FP4/FP8 低精度 × Blackwell / DGX Spark', pat:/nvfp4|mxfp4|\bfp8\b|fp4|blackwell|sm_?121a|sm_?120|dgx spark|b200|rtx 50|5090/i,
  d:'RTX 50 系 / Blackwell / sm_121a / DGX Spark 被写进硬件栏当第一目标，NVFP4/MXFP4/FP8 直接烧进 kernel：单张 5090 跑 27B 单流、Spark 跑 54B 全栈这类单机配置在明文里常见。',
  ex:['flux-engine','BARE','AtlasInf','TokenRush','Squid5090','Tela','RAD']},
 {t:'Apple Silicon 原生（MLX / Metal / ANE / NAX）', pat:/\bmlx\b|metal|\bane\b|apple|mps|coreml|\bnax\b/i, src:'hw',
  d:'从「能移植」变成「原生」：M 系 / Metal 4 / ANE / M5 Neural Accelerator（NAX）在硬件栏点名，一批引擎只为 Mac 构建。',
  ex:['rMLX','MTPLX','oMLX','Rapid-MLX','Cera','PrismMLX','refract','ANE-Infer']},
 {t:'投机解码标配化（MTP / EAGLE / DFlash / draft）', pat:/speculat|\bmtp\b|eagle|dflash|medusa|draft/i, src:'cd',
  d:'加速手段收敛到同一族：模型自带 MTP 头、EAGLE-3、DFlash2、draft 链——新引擎的核心设计栏里几乎是标配。',
  ex:['loopy','flux-engine','BARE','Turing Engine','MTPLX','PrismMLX','TokenRush']},
 {t:'KV cache：分层 / 压缩 / 复用 / PD 分离', pat:/kv|prefix cache|radix|paged|disaggregation|cache 复用|semantic/i, src:'cd',
  d:'显存优化的主战场：GPU-DRAM-SSD 分层、量化压缩、prefix/radix 复用、语义复用、PD 分离之间搬 KV。',
  ex:['LMServe','EasyKV','SemBlend','CrossPool','SplitZip','FlashStates','TokenSpeed']},
 {t:'小机器跑大模型：流式装载 / SSD / 主机内存', pat:/ssd|offload|流式加载|file-map|swap|低显存|极低显存|小显存|无 gpu|ram 上跑/i,
  d:'低显存甚至无 GPU 的机器跑大模型：权重逐层流式加载、file-map 到主机内存、MoE 只流式载路由到的专家。',
  ex:['AirLLM','InferSSD','DwarfStar','Magnitude','TurboFieldfare','lazy-moe','RAD']},
 {fam:true, t:'一引擎跨多平台（硬件栏点名 ≥3 类）',
  d:'CUDA 之外，ROCm/Vulkan、Intel（Arc/OpenVINO/SYCL）、Apple、CPU、NPU 被同一引擎在硬件栏逐个点名——异构覆盖是新引擎的默认卖点。',
  ex:['llama.cpp','Colibri','TensorSharp','VulkanForge','Ember','llmx','Janas']},
 {t:'OpenAI + Anthropic 双 API 成标配', pat:/openai|anthropic/i,
  d:'服务端引擎同时提供两家 API 已写进核心设计明文；agent / MCP / 工具调用友好的设计也越来越多。',
  ex:['flux-engine','memra','caix','ExQServe','llama.cpp','LocalAI','TextGen']},
 {t:'小众但锋利：单模型 / 单负载特化', pat:/特化|specializ|单模型|专为|专攻/i,
  d:'数量少但针对性强：为某一个模型或单流负载手写整条 decode kernel，用特化打通用引擎的通用性。',
  ex:['InklingEngine','qwisp','TokenRush','ANE-Infer','Halogen-Flash','TurboFieldfare']},
];
function renderInsights(){
  const box = document.getElementById('finsight'); if(!box) return;
  const metas = Object.values(FMETA);
  const hwf  = m => (Array.isArray(m.hardware)?m.hardware:[m.hardware]).join(' ');
  const blob = m => hwf(m)+' || '+String(m.core_design||'');
  const nfam = m => Object.values(INS_FAMS).reduce((n,re)=>n+(re.test(hwf(m))?1:0),0);
  const urlOf = name => { const r = repos.find(x=>x.short.toLowerCase()===String(name).toLowerCase()); return r? r.url : null; };
  let html = '<div class="ins-grid">';
  for(const T of INS_TRENDS){
    const hit = m => T.fam ? nfam(m)>=3
                 : T.src==='hw' ? T.pat.test(hwf(m))
                 : T.src==='cd' ? T.pat.test(String(m.core_design||''))
                 : T.pat.test(blob(m));
    const n = metas.filter(hit).length;
    const ex = (T.ex||[]).filter(e=>{ const m = metas.find(x=>x.short.toLowerCase()===String(e).toLowerCase()); return m && hit(m); });
    html += `<div class="ins-card"><h4>${esc(T.t)}<span class="ins-n">${n} / ${metas.length} 仓命中</span></h4>`+
      `<p>${esc(T.d)}</p><div class="ins-ex">`+
      ex.map(e=>{ const u = urlOf(e); return `<a${u?` href="${u}" target="_blank"`:''}>${esc(e)}</a>`; }).join('')+
      `</div></div>`;
  }
  html += '</div>';
  const top = repos.filter(r=>!r.user).slice().sort((a,b)=>g30(b)-g30(a)).slice(0,10);
  html += '<h3 class="frsub">值得关注的框架 · 近 30 天涨星 top10</h3>'+
    '<table><tr><th>框架</th><th>类别</th><th>当前 ⭐</th><th>近30天 +⭐</th><th>核心设计（meta 明文第一句）</th></tr>'+
    top.map(r=>{
      const m = FMETA[r.repo.toLowerCase()];
      const kind = m&&KIND[m.kind]? `<span class="frkind">${KIND[m.kind]}</span>` : '<span class="fq">?</span>';
      let cd = m? String(m.core_design||'') : '';
      cd = cd.split(/[；。]/)[0]; if(cd.length>72) cd = cd.slice(0,72)+'…';
      const g = g30(r);
      return `<tr data-i="${repos.indexOf(r)}"><td><span class="mark dot" style="width:10px;height:10px;background:${COL[r.ci%COL.length]}"></span><a href="${r.url}" target="_blank">${esc(r.short)}</a></td>`+
        `<td>${kind}</td><td class="num">${full(r.stars)}</td><td class="num">+${full(g)}</td><td>${cd? esc(cd) : '<span class="fq">?（未明文）</span>'}</td></tr>`;
    }).join('')+'</table>';
  const note = document.createElement('div');
  note.className = 'frnote';
  note.innerHTML = '趋势卡片 = 正则命中 294 仓 <code>frames_meta.json</code> 明文栏（hardware / core_design）的仓数，页内实时算，随每日刷新变动 · '+
    '例证 = 同样命中该正则的仓（未命中自动不显示） · 榜单 = <code>frames.json</code> history 按近 30 天涨星排序（与小图门槛同款 g30） · hover 行高亮对应曲线';
  box.innerHTML = html;
  box.appendChild(note);
  const t2 = box.querySelector('table');
  if(t2){
    t2.addEventListener('mouseover', ev=>{ const tr = ev.target && ev.target.closest && ev.target.closest('tr[data-i]'); if(tr) setHl(+tr.dataset.i); });
    t2.addEventListener('mouseleave', ()=>setHl(null));
  }
}
renderInsights();

// ---- star-history SVG → 历史曲线（tooling/gen_frames_data.py 同款逻辑的 JS 移植）----
const MON = {January:1,February:2,March:3,April:4,May:5,June:6,July:7,
             August:8,September:9,October:10,November:11,December:12};
const DAY = 86400000;
function parseStarSvg(svg, created, today, exact){
  const mk = s => Date.parse(s+'T00:00:00Z');
  const first = mk(created), end = mk(today), endY = new Date(end).getUTCFullYear();
  let xticks=[], yticks=[];
  const TRE = /<text[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\)"[^>]*>([^<]*)<\/text>/g;
  let m2;
  while((m2 = TRE.exec(svg))){
    const x=+m2[1], yy=+m2[2], lb=(m2[3]||'').trim();
    if(yy>400 && (/^20\d\d$/.test(lb) || lb in MON)) xticks.push([x,lb]);
    else if(x<=0){
      const v = !lb ? 0 : lb.endsWith('K') ? Math.round(parseFloat(lb)*1000) : parseInt(lb,10);
      if(!isNaN(v)) yticks.push([yy,v]);
    }
  }
  if(yticks.length<2) return null;
  yticks.sort((a,b)=>a[0]-b[0]);
  const zt = yticks.filter(t2=>t2[1]===0); if(!zt.length) return null;
  const zero = zt[zt.length-1];
  const top = yticks.reduce((a,b)=>b[1]>a[1]?b:a); if(top[0]===zero[0]) return null;
  const stars_of = yy => (zero[0]-yy)*top[1]/(zero[0]-top[0]);
  const iso = (y,mo) => y+'-'+String(mo).padStart(2,'0')+'-01';
  let px1,t1,px2,t2;
  if(xticks.length>=2){
    let best=null;
    for(let yr=endY; yr>=new Date(first).getUTCFullYear(); yr--){
      const pts=[]; let cy=yr, pmo=13, ok=true;
      for(const [,lb] of xticks){
        let mo;
        if(/^20\d\d$/.test(lb)){ cy=+lb; mo=1; }
        else { mo=MON[lb]; if(pts.length && mo<=pmo) cy++; }
        if(cy>endY){ ok=false; break; }
        pts.push(mk(iso(cy,mo))); pmo=mo;
      }
      if(!ok || pts.length!==xticks.length) continue;
      if(pts[0]>=first && pts[pts.length-1]<=end+45*DAY){ best=pts; break; }
    }
    if(!best) return null;
    px1=xticks[0][0]; t1=best[0];
    px2=xticks[xticks.length-1][0]; t2=best[best.length-1];
  } else if(xticks.length===1){
    const [px,lb] = xticks[0];
    let cands;
    if(/^20\d\d$/.test(lb)) cands=[mk(lb+'-01-01')];
    else { cands=[];
      for(let yr=endY; yr>=new Date(first).getUTCFullYear(); yr--) cands.push(mk(iso(yr,MON[lb]))); }
    const okc = cands.filter(d=>d>=first&&d<=end);
    const pick = okc.length ? okc[okc.length-1] : cands.filter(d=>d<=end).pop();
    if(!pick) return null;
    px1=px; t1=pick; px2=700; t2=end;
  } else { px1=0; t1=first; px2=700; t2=end; }
  if(t2===t1 || px2===px1) return null;
  const ppd = (px2-px1)/((t2-t1)/DAY);
  const px_of = d => px1 + ((d-t1)/DAY)*ppd;
  const ds = [...svg.matchAll(/<path[^>]*\bd="([^"]+)"/g)].map(x=>x[1]);
  if(!ds.length) return null;
  const d = ds.reduce((a,b)=>b.length>a.length?b:a);
  const pts=[]; let cx=0,cy=0,subx=0,suby=0,pcx=0,pcy=0,pcmd='';
  const steps=12;
  const cubic=(ax,ay,x1,y1,x2,y2,x,y)=>{ for(let k=1;k<=steps;k++){ const t=k/steps;
    pts.push([(1-t)**3*ax+3*(1-t)**2*t*x1+3*(1-t)*t*t*x2+t**3*x,
              (1-t)**3*ay+3*(1-t)**2*t*y1+3*(1-t)*t*t*y2+t**3*y]); } cx=x;cy=y; };
  const quad=(ax,ay,x1,y1,x,y)=>{ for(let k=1;k<=steps;k++){ const t=k/steps;
    pts.push([(1-t)**2*ax+2*(1-t)*t*x1+t*t*x, (1-t)**2*ay+2*(1-t)*t*y1+t*t*y]); } cx=x;cy=y; };
  for(const cm of d.matchAll(/([MmLlHhVvCcSsQqTtAaZz])([^MmLlHhVvCcSsQqTtAaZz]*)/g)){
    let u = cm[1].toUpperCase();
    let vals = (cm[2].match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g)||[]).map(Number);
    while(vals.length){
      const rel = u!==cm[1]; const oxx = rel?cx:0, oyy = rel?cy:0;
      const pair = n => vals.slice(0,n).map((v,j)=>v+(j%2?oyy:oxx));
      if(u==='M'){ cx=oxx+vals[0]; cy=oyy+vals[1]; subx=cx; suby=cy;
        pts.push([cx,cy]); vals=vals.slice(2); u='L'; continue; }
      if(u==='L'){ cx=oxx+vals[0]; cy=oyy+vals[1]; pts.push([cx,cy]); vals=vals.slice(2); continue; }
      if(u==='H'){ cx=oxx+vals[0]; pts.push([cx,cy]); vals=vals.slice(1); continue; }
      if(u==='V'){ cy=oyy+vals[0]; pts.push([cx,cy]); vals=vals.slice(1); continue; }
      if(u==='C' && vals.length>=6){ const [x1,y1,x2,y2,x,y]=pair(6);
        cubic(cx,cy,x1,y1,x2,y2,x,y); pcx=x2; pcy=y2; vals=vals.slice(6); continue; }
      if(u==='S' && vals.length>=4){ let x1,y1;
        if(pcmd==='C'||pcmd==='S'){ x1=2*cx-pcx; y1=2*cy-pcy; } else { x1=cx; y1=cy; }
        const [x2,y2,x,y]=pair(4); cubic(cx,cy,x1,y1,x2,y2,x,y); pcx=x2; pcy=y2; vals=vals.slice(4); continue; }
      if(u==='Q' && vals.length>=4){ const [x1,y1,x,y]=pair(4);
        quad(cx,cy,x1,y1,x,y); pcx=x1; pcy=y1; vals=vals.slice(4); continue; }
      if(u==='T' && vals.length>=2){ let x1,y1;
        if(pcmd==='Q'||pcmd==='T'){ x1=2*cx-pcx; y1=2*cy-pcy; } else { x1=cx; y1=cy; }
        const [x,y]=pair(2); quad(cx,cy,x1,y1,x,y); pcx=x1; pcy=y1; vals=vals.slice(2); continue; }
      if(u==='A' && vals.length>=7){ const x=oxx+vals[5], y=oyy+vals[6];
        pts.push([x,y]); cx=x; cy=y; vals=vals.slice(7); continue; }
      if(u==='Z'){ cx=subx; cy=suby; pts.push([cx,cy]); break; }
      if('CLSQTA'.includes(u)) break;
      return null;
    }
    pcmd = u;
  }
  if(pts.length<3) return null;
  const bk = new Map();
  for(const [x,y] of pts){ const b=Math.round(x*2)/2;
    if(!bk.has(b)) bk.set(b,[]); bk.get(b).push(y); }
  const cxs=[...bk.keys()].sort((a,b)=>a-b);
  const cys=cxs.map(x=>{ const a=bk.get(x); return a.reduce((p,q)=>p+q,0)/a.length; });
  const y_at = px => {
    if(px<cxs[0]||px>cxs[cxs.length-1]) return null;
    let lo=0, hi=cxs.length-1;
    while(hi-lo>1){ const mid=(lo+hi)>>1; if(cxs[mid]<=px) lo=mid; else hi=mid; }
    const tt=(px-cxs[lo])/((cxs[hi]-cxs[lo])||1);
    return cys[lo]+tt*(cys[hi]-cys[lo]);
  };
  const hist=[[created,0]]; let run=0;
  for(let d0=first+2*DAY; d0<end; d0+=2*DAY){
    const yy = y_at(px_of(d0)); if(yy==null) continue;
    const s = Math.max(0, Math.min(stars_of(yy), exact));
    run = Math.max(run, s);
    hist.push([new Date(d0).toISOString().slice(0,10), Math.round(run/100)*100]);
  }
  if(hist[hist.length-1][0]===today) hist.pop();
  hist.push([today, exact]);
  return hist;
}

// ---- 手动加入框架：验证通过即上图（存 localStorage，刷新自动重抓）----
const inp = document.getElementById('fr-inp');
const addBtn = document.getElementById('fr-addbtn');
const msg = document.getElementById('fr-msg');
const say = (txt,kind)=>{ msg.textContent = txt; msg.className = 'frmsg '+(kind||''); };
function normRepo(s){
  s = (s||'').trim().replace(/\.git$/,'');
  const m = s.match(/github\.com\/([^\/\s]+)\/([^\/\s#?]+)/i);
  if(m) s = m[1]+'/'+m[2];
  return /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(s) ? s : null;
}
const UKEY = 'hangshi.framesUser';
const saved = (()=>{ try{ return JSON.parse(localStorage.getItem(UKEY))||[] }catch(e){ return [] } })();
function saveUser(){
  try{ const u = repos.filter(r=>r.user).map(r=>r.repo);
    localStorage.setItem(UKEY, JSON.stringify([...new Set([...saved,...u])])); }catch(e){}
}
async function addRepo(path, quiet){
  if(repos.some(r=>r.repo.toLowerCase()===path.toLowerCase())){
    if(!quiet) say('已在图上：'+path,'err'); return false; }
  if(!quiet) say('验证 '+path+' …');
  let gh;
  try{
    const r = await fetch('https://api.github.com/repos/'+path);
    if(!r.ok) throw new Error(r.status===404 ? '仓库不存在'
      : r.status===403 ? 'GitHub API 限额（60/小时/IP），稍后再试' : 'GitHub API '+r.status);
    gh = await r.json();
  }catch(e){ if(!quiet) say('✗ '+e.message,'err'); return false; }
  let hist=null;
  try{
    const r2 = await fetch('https://api.star-history.com/svg?repos='+gh.full_name);
    if(r2.ok){
      const p = parseStarSvg(await r2.text(), gh.created_at.slice(0,10),
                             meta.generated.slice(0,10), gh.stargazers_count);
      if(p && p.length>=3) hist = p;
    }
  }catch(e){}
  if(!hist) hist = [[gh.created_at.slice(0,10),0],[meta.generated.slice(0,10),gh.stargazers_count]];
  repos.push({repo:gh.full_name, short:gh.name, url:gh.html_url,
              stars:gh.stargazers_count, created:gh.created_at.slice(0,10),
              history:hist, user:true, ci:manualCi++, desc:gh.description||''});
  vis.push(true);
  makeChip(repos.length-1); renderTable(); drawAll(); saveUser();
  if(!quiet) say('✓ '+gh.full_name+' ⭐ '+full(gh.stargazers_count)+' · 已上图'
    +(hist.length>2?'':'（star-history 无曲线，仅画两点）'),'ok');
  return true;
}
addBtn.onclick = ()=>{ const p = normRepo(inp.value);
  if(!p) say('格式：owner/repo 或 GitHub 仓库 URL','err'); else addRepo(p); };
inp.onkeydown = e=>{ if(e.key==='Enter') addBtn.click(); };
saved.forEach(p=>{ if(!repos.some(r=>r.repo.toLowerCase()===p.toLowerCase())) addRepo(p, true); });
const qAdd = new URLSearchParams(location.search).get('add');
if(qAdd){ const p = normRepo(qAdd); if(p) addRepo(p); }
step('重绘…',.92);
drawAll();
if(onStep) onStep('已更新 ✓',1);
};
window.__initFrames();
