// agents.js — 由 tooling 拆分自旧单页 web/charts.html（glorysdj 2026-12-27 分页面改版）。
// Agent 框架图模块（原 s4，自启动 __initAgents）。
/* ============ Tab · Agent 框架图：GitHub stars × 时间（data/agents.json）============
   2026-12-17 新建（glorysdj："接下来新建一个Agent框架图，将github上的agent 框架信息也整理出来"）。
   机制与推理框架图 tab 同款克隆：固定色系 14+ 槽固定顺序、x 轴共用谱系图坐标、
   右侧纵坐标 + 线尾直接标注 + 图例过滤 + 表格四栏元数据。档位按 agent 生态的量级重定：
   ≥100k ⭐ 每 50k / 20k–100k 每 10k / <20k 每 2k；136 仓全量上图（无 <1k 门槛那种过滤）。
   当前值 = GitHub API 精确；历史 = Wayback 快照精确读数 + star-history 曲线重建补洞。*/
window.__initAgents = async function(onStep){
// 刷新 = 整块重跑：先换新空 svg（旧 hover 监听随旧节点一并废弃），再清空图例/形状条/表/洞察容器
['chart-agents-big','chart-agents-mid','chart-agents-small'].forEach(id=>{
  const o = document.getElementById(id); if(!o) return;
  const n = document.createElementNS('http://www.w3.org/2000/svg','svg'); n.id = id;
  o.parentNode.replaceChild(n, o); });
['atable','ainsight','ag-shapebar'].forEach(id=>{ const e = document.getElementById(id); if(e) e.innerHTML=''; });
const step = (msg,frac)=>{ if(onStep) onStep(msg,frac); };
step('agents.json…',.1);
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
const leg = document.getElementById('ag-legend');
let meta;
try { meta = await fetch('data/agents.json',{cache:'no-store'}).then(r=>r.json()); }
catch(e){ leg.textContent = 'agents.json 未生成：先运行 tooling/gen_agent_data.py'; throw e; }
const repos = meta.repos;
const vis = repos.map(()=>true);
// 用法八类（2026-12-17 glorysdj 定口径）：kind 只存在 agent_meta.json；形状 = 类别图标，图例/表格/线尾统一
const KIND = {orchestrate:'编排框架', lowcode:'低代码/平台', coding:'Coding Agent',
              browser:'Browser Use', computer:'Computer Use', robot:'Robot Use',
              memory:'记忆层', research:'研究代理'};
const ASHAPE = {orchestrate:'○', lowcode:'▢', coding:'▲', browser:'◆', computer:'⬠', robot:'✶', memory:'⬡', research:'✦'};
const kindOff = new Set();          // 形状条上被整类关掉的类别
// AMETA 稍后异步加载（图先画）；提前声明，早期 yscale 调用踩空表 = 无类别、恒显示
var AMETA = {}, AMETA_GEN = '';
const kindOf = r => { const m = AMETA[r.repo.toLowerCase()]; return m ? m.kind : null; };
const shown = i => vis[i] && !kindOff.has(kindOf(repos[i]));   // kindOf 一律收 repo 对象
// agent_meta.json 提前取回：形状条计数与 chip 形状都在图例构造时要 kind
step('agent_meta.json…',.45);
try {
  const fm = await fetch('data/agent_meta.json',{cache:'no-store'}).then(r=>r.json());
  AMETA_GEN = fm.generated || '';
  fm.meta.forEach(m=>{ AMETA[m.repo.toLowerCase()] = m; });
} catch(e){ /* 元数据文件缺失：表格只出 ⭐ 与创建，四栏留 ? */ }
// 颜色按固定名单映射（缺库/手动增删不串色）；手动系列从名单尾往后取色。
// ORDER = gen_agent_data.py REPOS 同款顺序、一律小写（2026-12-17 首波 90 仓 + 二波补 5 + 三波补 Skydive 线 4 + 四波补 Skydive 平替 6，共 105；2027-01-03 收录漏收 28 仓至 133、撤已归档 6 仓并清 UI-TARS-desktop 残留至 127、再补 robot 策略层 9 仓，共 136；追加不重排）。
const ORDER = ["langchain-ai/langchain","langchain-ai/langgraph","langchain-ai/langgraphjs",
  "langchain-ai/deepagents","ag2ai/ag2","microsoft/semantic-kernel",
  "crewaiinc/crewai","foundationagents/metagpt","openbmb/chatdev","openbmb/xagent",
  "camel-ai/camel","huggingface/smolagents","agentscope-ai/agentscope","openai/swarm",
  "openai/openai-agents-python","pydantic/pydantic-ai","agno-agi/agno","letta-ai/letta",
  "microsoft/promptflow","julep-ai/julep","genkit-ai/genkit",
  "vercel/ai","mastra-ai/mastra","voltagent/voltagent","google/adk-python","google/adk-js",
  "google/adk-java","google/ax","strands-agents/harness-sdk","elizaos/eliza",
  "scisharp/botsharp","agentuniverse-ai/agentuniverse","trpc-group/trpc-agent-go",
  "agentera/agently","wanxingai/lightagent","agentjido/jido","thousandbirdsinc/chidori",
  "yomorun/yomo","go-kratos/blades","clacky-ai/openclacky","evalstate/fast-agent",
  "demondamon/agenticx","shenseanchen/waku-agent","tencentcloudadp/youtu-agent",
  "google-antigravity/antigravity-sdk-python","kagent-dev/kagent",
  "microsoft/agent-framework","omnigent-ai/omnigent",
  "langgenius/dify","langflow-ai/langflow","n8n-io/n8n",
  "kortix-ai/companyos","copilotkit/copilotkit","composiohq/composio",
  "activepieces/activepieces","1panel-dev/maxkb","paperclipai/paperclip",
  "openclaw/openclaw","anomalyco/opencode","stablyai/orca","deepseek-ai/deepseek-harness","nousresearch/hermes-agent",
  "google-gemini/gemini-cli","openhands/openhands","swe-agent/swe-agent","aider-ai/aider",
  "cline/cline","aaif-goose/goose","ruvnet/ruflo","herdrdev/herdr","kilo-org/kilocode",
  "codewhale-hq/codewhale","tinyhumansai/openhuman","openinterpreter/openinterpreter",
  "yoheinakajima/babyagi","significant-gravitas/autogpt",
  "hkuds/nanobot","zhayujie/cowagent","agentscope-ai/qwenpaw",
  "anthropics/claude-code","openai/codex","ultraworkers/claw-code","earendil-works/pi","qwenlm/qwen-code","bytedance/trae-agent",
  "browser-use/browser-use","browserbase/stagehand","skyvern-ai/skyvern",
  "nanobrowser/nanobrowser","jackwener/opencli",
  "core-mate/opengui",
  "trycua/cua","vercel-labs/agent-desktop","simular-ai/agent-s","othersideai/self-operating-computer","microsoft/magentic-ui",
  "mem0ai/mem0","getzep/graphiti","topoteretes/cognee",
  "hindsightai/hindsight",
  "thedotmack/claude-mem","volcengine/openviking","supermemoryai/supermemory","memorilabs/memori","nevamind-ai/memu","evermind-ai/everos",
  "assafelovic/gpt-researcher","bytedance/deer-flow","miromindai/miroflow",
  "karpathy/autoresearch","stanford-oval/storm","alibaba-nlp/deepresearch","learningcircuit/local-deep-research","miromindai/mirothinker",
  "x-plug/mobileagent","huggingface/lerobot","physical-intelligence/openpi",
  "openvla/openvla","nvidia/isaac-gr00t","real-stanford/diffusion_policy","markfzp/mobile-aloha","starvla/starvla","dexmal/dexbotic","tonyzhaozh/aloha","octo-models/octo","thu-ml/roboticsdiffusiontransformer",
  "walidboulanouar/freefall","anil-matcha/open-skydive","saadkamal/opensky","lymvista/deskdive",
  "web-casa/divemakeup","milind-soni/tiptour-macos","icodehq/icode-dive","mig-nju/miniskydive","valen-team/valen-skydive","eschatialabs/localdive"];
let manualCi = ORDER.length;
repos.forEach(r=>{ const ix = ORDER.indexOf(r.repo.toLowerCase()); r.ci = ix>=0 ? ix : manualCi++; });

// ---- geometry: x 轴照谱系图坐标 —— 2026 以前按年分段，2026 按季度分段（与推理框架图同公式同保底宽）----
const L=50, R=270, T=18, BOT=34;
// yr0 下限钉 2023：与 Tab1/Tab3 同窗保证段数恒 7、三图同宽；2022 年建库的（LangChain 2022-10）左段由 clipPath 裁掉
const yr0 = Math.max(2023, Math.min(2025, new Date(Math.min(...repos.map(r=>D(r.created)))).getUTCFullYear()));
let segT, segQ, spanX;
function setSeg(){
  segT = segQ = (Math.max(1720, hangshiAvail()) - L - R)/7;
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
// ---- 拆三张图：≥100k ⭐ 每 50k 一档 / 20k–100k ⭐ 每 10k 一档 / <20k ⭐ 每 2k 一档（agent 生态量级比推理框架大一档，档位重定）----
const HB=58;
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
let onLabelHover = null;
function makeChart(svgId, lo, hi, step){
  const svg = document.getElementById(svgId);
  const inG = r => r.stars >= lo && r.stars < hi;
  const members = () => repos.map((r,i)=>({r,i})).filter(o=>inG(o.r));
  let top=0, plotH=0, W=0, H=0, stepH=HB;
  function yscale(){
    const ms = members();
    const maxS = ms.length ? Math.max(...ms.map(o=>o.r.stars)) : step;
    top = 0; while(top <= maxS) top += step;
    // 线尾标签避让 17px/条：系列多时自动拉高一档高度，保证标签零重叠
    const nVis = ms.filter(o=>shown(o.i)).length;
    stepH = Math.max(HB, (nVis*18+12)/(top/step));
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
    // 绘图区裁剪：2023 前创建的仓曲线左段不越过 y 轴画到刻度列上
    const defs = el('defs');
    const cp = el('clipPath',{id:svgId+'-clip'});
    cp.appendChild(el('rect',{x:L, y:T, width:spanX, height:plotH}));
    defs.appendChild(cp); svg.appendChild(defs);
    members().forEach(({r,i})=>{
      if(!shown(i)) return;
      const c = COL[r.ci%COL.length];
      const d = r.history.map((p,j)=>(j?'L':'M')+x(D(p[0])).toFixed(1)+' '+y(p[1]).toFixed(1)).join('');
      const attrs = {d, fill:'none', stroke:c, 'stroke-width':2,
        'stroke-linejoin':'round','stroke-linecap':'round',
        'clip-path':`url(#${svgId}-clip)`};
      if(r.user) attrs['stroke-dasharray'] = '7 4';
      attrs['data-s'] = i;
      svg.appendChild(el('path',attrs));
      const last = r.history[r.history.length-1];
      svg.appendChild(el('circle',{cx:x(D(last[0])), cy:y(last[1]), r:3.5, fill:c,
        stroke:'var(--surface-1)','stroke-width':2,'data-s':i}));
      const dt = el('circle',{r:3.5, fill:c, stroke:'var(--surface-1)','stroke-width':2,
        visibility:'hidden','data-s':i});
      dots.push({i, el:dt}); svg.appendChild(dt);
    });
    // 线尾直接标注：贴着各自端点，间距 18px 不挤（17px 框高会贴碰）；被挪位的用同色引导线连回线端点
    const ends = members().filter(o=>shown(o.i))
      .map(o=>({r:o.r,i:o.i,c:COL[o.r.ci%COL.length],y:y(o.r.stars)}))
      .sort((a,b)=>a.y-b.y);
    for(let i=1;i<ends.length;i++)
      if(ends[i].y < ends[i-1].y+18) ends[i].y = ends[i-1].y+18;
    const bot = T+plotH+7;
    for(let i=ends.length-1;i>=0;i--){
      if(i===ends.length-1){ if(ends[i].y > bot) ends[i].y = bot; }
      else if(ends[i].y > ends[i+1].y-18) ends[i].y = ends[i+1].y-18;
      if(ends[i].y < T+4) ends[i].y = T+4;
    }
    for(let i=1;i<ends.length;i++)   // 顶端钳位可能压缩下方间距：再自下而上补一次（stepH 自适应保证放得下）
      if(ends[i].y < ends[i-1].y+18) ends[i].y = ends[i-1].y+18;
    ends.forEach(e=>{
      const ye = y(e.r.stars);
      const xe = x(D(e.r.history[e.r.history.length-1][0]));
      const xl = L+spanX+56;
      if(Math.abs(e.y - ye) > 4)
        svg.appendChild(el('line',{x1:xe+3, y1:ye, x2:xl-4, y2:e.y, stroke:e.c,
          'stroke-width':1.2, opacity:.8,'data-s':e.i}));
      const t1 = el('text',{x:xl, y:e.y+4, class:'flab', 'font-size':'11.5px','data-s':e.i});
      t1.textContent = (ASHAPE[kindOf(e.r)]||'') + e.r.short;
      const tv = el('tspan',{class:'flab2', dx:4});
      tv.textContent = full(e.r.stars);
      t1.appendChild(tv); svg.appendChild(t1);
    });
    svg.appendChild(cross);
    applyHl();
  }
  let hl = null;
  function applyHl(){
    svg.classList.toggle('hl-on', hl!==null);
    svg.querySelectorAll('[data-s]').forEach(n=>
      n.classList.toggle('hl', hl!==null && n.getAttribute('data-s')===String(hl)));
  }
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
      .filter(o=>shown(o.i)).sort((a,b)=>b.s-a.s);
    tip.innerHTML = '<b>'+day+'</b>' + rows.map(o=>
      `<div class="row"><span class="mark dot" style="width:10px;height:10px;background:${COL[o.r.ci%COL.length]}"></span>${ASHAPE[kindOf(o.r)]||''} ${o.r.short} ≈ ${full(Math.round(o.s/10)*10)} ⭐</div>`).join('');
    tip.style.display='block';
    tip.style.left = Math.min(ev.clientX+14, innerWidth-260)+'px';
    tip.style.top = Math.min(ev.clientY+14, innerHeight-320)+'px';
  });
  svg.addEventListener('mouseleave', hide);
  yscale();
  svg.addEventListener('mouseover', ev=>{
    if(!onLabelHover) return;
    const s = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-s');
    onLabelHover((s===null || s===undefined) ? null : +s);
  });
  return { yscale, draw,
    setHl(v){ hl = v; applyHl(); },
    hide(){ cross.setAttribute('visibility','hidden');
      dots.forEach(d=>d.el.setAttribute('visibility','hidden')); } };
}
const cBig = makeChart('chart-agents-big', 100000, Infinity, 50000);
const cMid = makeChart('chart-agents-mid', 20000, 100000, 10000);
const cSmall = makeChart('chart-agents-small', 0, 20000, 2000);
function drawAll(){ cBig.yscale(); cMid.yscale(); cSmall.yscale(); cBig.draw(); cMid.draw(); cSmall.draw(); }
let rzT3; const rzH = ()=>{ clearTimeout(rzT3); rzT3=setTimeout(()=>{ setSeg(); drawAll(); },200); };
if(window.__rzAoff) window.__rzAoff(); addEventListener('resize',rzH); window.__rzAoff = ()=>removeEventListener('resize',rzH);

// ---- hover 联动：表格行 / chip / 线尾标签 → 三张图只突出这条曲线 ----
function setHl(i){
  cBig.setHl(i); cMid.setHl(i); cSmall.setHl(i);
  document.querySelectorAll('#tab-agents .frchip').forEach(b=>b.classList.toggle('hl', i!==null && b.dataset.i===String(i)));
  document.querySelectorAll('#atable tr[data-i]').forEach(tr=>tr.classList.toggle('hl', i!==null && tr.dataset.i===String(i)));
}
onLabelHover = setHl;

// ---- legend chips: 点击过滤（136 仓全量上图，chip 全给；形状 = 用法类别）----
const note = document.createElement('span');
note.textContent = '点图例过滤 · 当前值 = GitHub API 精确 · 历史 = Wayback 快照 + star-history 重建（中间点 ≈）· 手动添加存本浏览器 · 刷新于 '+meta.generated.slice(0,10);
leg.innerHTML=''; leg.appendChild(note);
function makeChip(i){
  const r = repos[i];
  const b = document.createElement('button');
  b.className = 'frchip'+(r.user?' user':'');
  const kk = kindOf(r);
  b.innerHTML = `<span class="mark dot" style="width:10px;height:10px;background:${COL[r.ci%COL.length]}"></span>${kk?`<span class="ags">${ASHAPE[kk]}</span>`:''}${r.short} ${full(r.stars)}`;
  b.dataset.i = i;
  b.onclick = ()=>{ vis[i] = !vis[i]; b.classList.toggle('off', !shown(i)); hide(); drawAll(); };
  b.onmouseenter = ()=>setHl(i);
  b.onmouseleave = ()=>setHl(null);
  leg.insertBefore(b, note);
}
repos.forEach((r,i)=>makeChip(i));

// ---- hover: crosshair + tooltip（显示中的系列按 stars 降序）----
const tip = document.getElementById('atip');
function starsAt(h, t){
  if(t <= D(h[0][0])) return h[0][1];
  if(t >= D(h[h.length-1][0])) return h[h.length-1][1];
  let lo=0, hi=h.length-1;
  while(hi-lo>1){ const m=(lo+hi)>>1; (D(h[m][0])<=t)?lo=m:hi=m; }
  const t0=D(h[lo][0]), t1=D(h[hi][0]);
  return h[lo][1] + (t-t0)/(t1-t0)*(h[hi][1]-h[lo][1]);
}
function hide(){ tip.style.display='none'; cBig.hide(); cMid.hide(); cSmall.hide(); }
const g30 = r => r.stars - starsAt(r.history, D(r.history[r.history.length-1][0]) - 30*864e5);

// ---- 形状条：8 个用法类别 = 图例按钮（仓数降序），点一类 = 三张图整类显隐（表格不受影响）----
const shbar = document.getElementById('ag-shapebar');
const shnote = document.createElement('span');
shnote.textContent = '形状 = 用法类别 · 点类别 = 三张图整类开关 · 数字 = 该类仓数 ·';
shbar.appendChild(shnote);
Object.keys(KIND).sort((a,b)=>repos.filter(r=>kindOf(r)===b).length-repos.filter(r=>kindOf(r)===a).length).forEach(k=>{
  const n = repos.filter(r=>kindOf(r)===k).length;
  const b = document.createElement('button');
  b.className = 'frchip';
  b.innerHTML = `<span class="ags">${ASHAPE[k]}</span>${KIND[k]} ${n}`;
  b.onclick = ()=>{ kindOff.has(k) ? kindOff.delete(k) : kindOff.add(k);
    b.classList.toggle('off', kindOff.has(k));
    document.querySelectorAll('#ag-legend .frchip[data-i]').forEach(cb=>cb.classList.toggle('off', !shown(+cb.dataset.i)));
    hide(); drawAll(); };
  shbar.appendChild(b);
});

// ---- 表格视图：当前 ⭐ + 四栏元数据（data/agent_meta.json，手工采集自各仓 README 明文）----
/* meta 已在图例前取回 */
const esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cell = v => {
  const parts = (Array.isArray(v) ? v : [v]).map(x=>String(x));
  if(parts.length===1 && (parts[0]==='?'||parts[0]==='')) return '<span class="fq">?</span>';
  return parts.map(p=> p==='?' ? '<span class="fq">?（未明文）</span>' : esc(p))
              .join('<span class="fq"> · </span>');
};
function renderTable(){
  const box = document.getElementById('atable'); box.innerHTML='';
  const t = document.createElement('table');
  t.innerHTML = '<tr><th>Agent 框架</th><th>类别</th><th>创建</th><th>当前 ⭐</th>'+
    '<th>语言</th><th>来源</th><th>兼容模型</th><th>核心设计</th></tr>' +
    repos.slice().sort((a,b)=>b.stars-a.stars).map(r=>{
      const m = AMETA[r.repo.toLowerCase()];
      const kind = m && KIND[m.kind] ? `<span class="frkind">${KIND[m.kind]}</span>` : '<span class="fq">?</span>';
      const kk = kindOf(r);
      return `<tr data-i="${repos.indexOf(r)}"><td><span class="mark dot" style="width:10px;height:10px;background:${COL[r.ci%COL.length]}"></span>${kk?`<span class="ags">${ASHAPE[kk]}</span>`:''}<a href="${r.url}" target="_blank">${esc(r.short)}</a>${r.user?'（手动）':''}</td>`+
        `<td>${kind}</td><td class="num">${r.created}</td><td class="num">${full(r.stars)}</td>`+
        `<td>${cell(m?m.language:'?')}</td><td>${cell(m?m.origin:'?')}</td>`+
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
  note.innerHTML = '四栏只取各仓 README 明文，<span class="fq">?</span> = 未明文 · 原文引证见 <code>web/data/agent_meta.json</code> 的 evidence（抓取于 '+
    (AMETA_GEN? AMETA_GEN.slice(0,10) : '未生成')+'）· 按当前 ⭐ 降序 · hover 行或 chip 高亮对应曲线';
  box.appendChild(note);
}
renderTable();

// ---- insights：流行思路 + 值得关注（与推理框架图同款口径）----
// 诚实口径：卡片结论不凭记忆——每条正则打在 agent_meta.json 的明文栏上（blob = models+core_design / md = 只看 models / cd = 只看 core_design），
// 命中数页内实时算（随每日 CI 刷新不腐）；例证仓必须同样命中该正则，不命中自动不显示。
// 值得关注榜 = agents.json 全仓按 g30()（近30天涨星）降序 top10，排除手动系列；理由列直接引 meta 核心设计栏第一句。
const INS_TRENDS = [
 {t:'MCP / 工具调用生态', pat:/\bmcp\b|tool call|tool use|function call|工具调用/i,
  d:'MCP 与 function/tool calling 写进核心设计与兼容栏：接现成工具服务器、把任意 API 变成 agent 动作，已是新框架的默认入口。',
  ex:['LangChain','Composio','Agno','Google ADK','OpenHands','CrewAI']},
 {t:'多智能体协作（角色 / 团队 / 群聊）', pat:/multi-agent|多智能体|agent team|crew|role|群聊|swarm|dev team|software company/i,
  d:'一个 agent 不够就组一队：软件公司流水线、群聊辩论、角色分工在多个框架的明文里点名，编排层把"协作协议"当一等公民。',
  ex:['MetaGPT','ChatDev','CAMEL','CrewAI','AutoGen','AG2']},
 {t:'记忆与状态持久化', pat:/memory|persist|checkpoint|长期记忆|记忆层|state 管理|context 管理/i,
  d:'跨会话不失忆：向量/图谱记忆、事件溯源状态、checkpoint 恢复写进核心设计；专门的记忆层框架成类。',
  ex:['Letta','Mem0','LangGraph','Graphiti','Hindsight','Cognee']},
 {t:'终端 / 编码代理 harness', pat:/terminal|编码|coding agent|\bide\b|\bcli\b|swe|software engineering/i,
  d:'最大的一族：直接住进终端/编辑器的编码代理——终端 UI、git 权限、上下文管理、自动修 CI 是明文关键词。',
  ex:['OpenClaw','OpenCode','Cline','Aider','Goose','OpenHands','Gemini CLI']},
 {t:'浏览器 / computer use 操作', pat:/browser|gui|computer use|网页|web ui|desktop/i,
  d:'让 agent 用手而不是只有嘴：浏览器自动化 / 屏幕操作被点名，DOM+视觉双通道、失败重试写进核心设计。',
  ex:['Browser Use','Stagehand','Skyvern','OpenGUI','UI-TARS','UI-TARS Desktop','Mobile-Agent']},
 {t:'语音+屏幕代理（Skydive 平替潮）', pat:/语音|voice/i,
  d:'OpenAI Skydive 发布后带火一批语音+屏幕开源平替：planner 每行命令即执行、safety gate 前置、本地 Whisper/Ollama 可全离线、再用 MCP 把屏幕能力接给编码代理；官方 SDK 的 voice 模式也在明文里点名。',
  ex:['freefall','open-skydive','OpenSky','DeskDive','MiniSkydive','localdive','icode-dive']},
 {t:'多供应商模型兼容（含本地模型）', pat:/openai|anthropic|claude|gemini|ollama|local model|任意模型|any llm|litellm|provider/i, src:'md',
  d:'兼容栏普遍点名多家供应商与本地模型（Ollama/vLLM 类）：换模型一行配置，不锁供应商。',
  ex:['LangChain','PydanticAI','Vercel AI SDK','Agno','Semantic Kernel','ElizaOS']},
 {t:'低代码 / 可视化搭建', pat:/visual|拖拽|low-code|no-code|workflow ui|节点式|drag/i,
  d:'不写代码也搭 agent：拖拽画布 / 节点工作流写进明文，编排框架与低代码平台在中间会师。',
  ex:['Dify','Langflow','Flowise','n8n']},
 {t:'图 / 状态机式编排（graph · dag）', pat:/\bgraph\b|state machine|\bdag\b|工作流编排|节点编排|checkpointing/i,
  d:'从链到图：显式状态机、DAG、可回溯 checkpoint 成为编排骨架——可观察、可恢复、可重放比"自由发挥"更被强调。',
  ex:['LangGraph','LangGraph.js','Mastra','Google ADK','DeepAgents']},
];
function renderInsights(){
  const box = document.getElementById('ainsight'); if(!box) return;
  const metas = Object.values(AMETA);
  const mdof = m => (Array.isArray(m.models)?m.models:[m.models]).join(' ');
  const blob = m => mdof(m)+' || '+String(m.core_design||'');
  const urlOf = name => { const r = repos.find(x=>x.short.toLowerCase()===String(name).toLowerCase()); return r? r.url : null; };
  let html = '<div class="ins-grid">';
  for(const T of INS_TRENDS){
    const hit = m => T.src==='md' ? T.pat.test(mdof(m))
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
  html += '<h3 class="frsub">值得关注的 Agent 框架 · 近 30 天涨星 top10</h3>'+
    '<table><tr><th>Agent 框架</th><th>类别</th><th>当前 ⭐</th><th>近30天 +⭐</th><th>核心设计（meta 明文第一句）</th></tr>'+
    top.map(r=>{
      const m = AMETA[r.repo.toLowerCase()];
      const kind = m&&KIND[m.kind]? `<span class="frkind">${KIND[m.kind]}</span>` : '<span class="fq">?</span>';
      let cd = m? String(m.core_design||'') : '';
      cd = cd.split(/[；。]/)[0]; if(cd.length>72) cd = cd.slice(0,72)+'…';
      const g = g30(r);
      const kk = kindOf(r);
      return `<tr data-i="${repos.indexOf(r)}"><td><span class="mark dot" style="width:10px;height:10px;background:${COL[r.ci%COL.length]}"></span>${kk?`<span class="ags">${ASHAPE[kk]}</span>`:''}<a href="${r.url}" target="_blank">${esc(r.short)}</a></td>`+
        `<td>${kind}</td><td class="num">${full(r.stars)}</td><td class="num">+${full(g)}</td><td>${cd? esc(cd) : '<span class="fq">?（未明文）</span>'}</td></tr>`;
    }).join('')+'</table>';
  const note = document.createElement('div');
  note.className = 'frnote';
  note.innerHTML = '趋势卡片 = 正则命中 136 仓 <code>agent_meta.json</code> 明文栏（models / core_design）的仓数，页内实时算，随每日刷新变动 · '+
    '例证 = 同样命中该正则的仓（未命中自动不显示） · 榜单 = <code>agents.json</code> history 按近 30 天涨星排序 · hover 行高亮对应曲线';
  box.innerHTML = html;
  box.appendChild(note);
  const t2 = box.querySelector('table');
  if(t2){
    t2.addEventListener('mouseover', ev=>{ const tr = ev.target && ev.target.closest && ev.target.closest('tr[data-i]'); if(tr) setHl(+tr.dataset.i); });
    t2.addEventListener('mouseleave', ()=>setHl(null));
  }
}
renderInsights();

// ---- star-history SVG → 历史曲线（tooling/gen_agent_data.py 同款逻辑的 JS 移植；与推理框架图同一份算法）----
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

// ---- 手动加入 Agent 框架：验证通过即上图（存 localStorage，刷新自动重抓）----
const inp = document.getElementById('ag-inp');
const addBtn = document.getElementById('ag-addbtn');
const msg = document.getElementById('ag-msg');
const say = (txt,kind)=>{ msg.textContent = txt; msg.className = 'frmsg '+(kind||''); };
function normRepo(s){
  s = (s||'').trim().replace(/\.git$/,'');
  const m = s.match(/github\.com\/([^\/\s]+)\/([^\/\s#?]+)/i);
  if(m) s = m[1]+'/'+m[2];
  return /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(s) ? s : null;
}
const UKEY = 'hangshi.agentsUser';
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
              history:hist, user:true, ci:manualCi++});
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
step('重绘…',.92);
drawAll();
if(onStep) onStep('已更新 ✓',1);
};
window.__initAgents();
