// lineage.js — 由 tooling 拆分自旧单页 web/charts.html（glorysdj 2026-12-27 分页面改版）。
// 谱系图模块：helpers + 数据加载 + 四谱渲染（原 s1）。
// 两 tab 共用的宽度探针（glorysdj 2026-12-12："宽度用百分比，不要固定大小"）：
// 优先量实际容器 clientWidth；所在 tab 被 hidden 时量为 0，退回按页面几何推导等效值。
// 返回值 = 容器 padding 内的可用宽（clientWidth − 8×2）。
function hangshiAvail(){
  for(const id of ['chartwrap2','chartwrap','chartwrap3','chartwrap4']){
    const w = document.getElementById(id).clientWidth;
    if(w > 200) return w - 16;
  }
  const fw = document.querySelector('.framewrap');
  if(fw && fw.clientWidth > 200) return fw.clientWidth - 16;
  const vw = document.documentElement.clientWidth;
  const p = Math.min(40, Math.max(12, vw*0.03));   // .viz-root 横向 padding clamp(12px,3vw,40px)
  return vw - 2*p - 18;                            // 18 = wrap 边框 2 + padding 16
}
const TICKS = [0,1,7,14,32,100,300,500,1000,2000,3000];
// omni（图像/视频/3D/编辑）都在 0.6B–80B，0→3T 刻度全挤在左缘；换同 10 档的分段刻度（glorysdj 2026-12-16）
const TICKS_IMG = [0,1,2,4,6,9,14,22,35,55,90];
const SVGNS = 'http://www.w3.org/2000/svg';
const el = (t,a={}) => { const n=document.createElementNS(SVGNS,t);
  for(const k in a) n.setAttribute(k,a[k]); return n; };

// omni 类别形状（glorysdj 2026-12-16："image-gen 和 video-gen 以及其他的类别用不同形状的点来表示模型"）
// 圆=图像生成 · 方=视频生成 · 三角=3D 生成 · 菱形=图像编辑 · 五边形=语音识别 · 六边形=语音合成 · 六角星=视频超分 · 四角星=全模态
// text-gen 一律保持圆
const SHAPE = {'image-gen':'circle','video-gen':'square','3d-gen':'triangle','image-edit':'diamond',
  'stt':'pentagon','tts':'hexagon','video-upscale':'star','omni':'fourstar'};
const polyPath = (cx,cy,pts) => 'M'+pts.map(q=>q.map(v=>+v.toFixed(2)).join(' ')).join('L')+'Z';
function shapePath(sh,cx,cy,R){   // 面积等效缩放：与半径 R 的圆同面积
  if(sh==='square'){const s=R*0.886; return `M${cx-s} ${cy-s}H${cx+s}V${cy+s}H${cx-s}Z`;}
  if(sh==='diamond'){const d=R*1.253; return `M${cx} ${cy-d}L${cx+d} ${cy}L${cx} ${cy+d}L${cx-d} ${cy}Z`;}
  if(sh==='pentagon'||sh==='hexagon'){   // 正多边形外接圆半径：五边 1.148R / 六边 1.100R → 面积 = πR²
    const n = sh==='pentagon' ? 5 : 6, R2 = R*(n===5?1.148:1.100);
    return polyPath(cx,cy,Array.from({length:n},(_,i)=>{const a=-Math.PI/2+i*2*Math.PI/n;
      return [cx+R2*Math.cos(a), cy+R2*Math.sin(a)];}));
  }
  if(sh==='star'){                       // 六角星：外径 1.380R、内径 0.55×外径 → 面积 = πR²
    const Ro=R*1.380, Ri=Ro*0.55;
    return polyPath(cx,cy,Array.from({length:12},(_,i)=>{const a=-Math.PI/2+i*Math.PI/6, rr=i%2?Ri:Ro;
      return [cx+rr*Math.cos(a), cy+rr*Math.sin(a)];}));
  }
  if(sh==='fourstar'){                   // 四角星（全模态 omni）：外径 1.666R、内径 0.4×外径 → 面积 2.828·Ro·Ri = πR²
    const Ro=R*1.666, Ri=Ro*0.4;
    return polyPath(cx,cy,Array.from({length:8},(_,i)=>{const a=-Math.PI/2+i*Math.PI/4, rr=i%2?Ri:Ro;
      return [cx+rr*Math.cos(a), cy+rr*Math.sin(a)];}));
  }
  const R2=R*1.554;               // 等边三角形外接圆半径，面积 = πR²
  const p=[[cx,cy-R2],[cx+.866*R2,cy+.5*R2],[cx-.866*R2,cy+.5*R2]];
  return 'M'+p.map(q=>q.join(' ')).join('L')+'Z';
}
function marker(r,x,y,rad,attrs){
  const sh = r.category==='text-gen' ? 'circle' : (SHAPE[r.category]||'circle');
  if(sh==='circle') return el('circle',Object.assign({cx:x,cy:y,r:rad},attrs));
  return el('path',Object.assign({d:shapePath(sh,x,y,rad),'stroke-linejoin':'round'},attrs));
}

// label painter: only parameter tokens ("230B", "1T", "A10B") are bold;
// names, dashes and tokens like "8x22B" stay plain; no backgrounds anywhere
const SIZE_TOK = /(?<![a-zA-Z0-9])(A?\d+(?:\.\d+)?[BT])/;
// 特别火判定（glorysdj 2026-12-27："根据点赞数将特别火的用红色字体显示"）：
// HF 赞 ≥1500 → 标注红字（.fire 类，site.css --hot-red）；其余模型字体颜色统一。
// 阈值与主页 index.html 手工同步。
const FIRE_LIKES = 1500;
// pinned-family highlighted labels get a yellow chip behind the text;
// the chip is sized by measuring the rendered text, so it hugs the glyphs
// （绿 Flash chip 已按 glorysdj 2026-12-27 撤掉——"不需要区分flash了"）
function addLabel(svg, name, x, y, anchor, hl, chip, fire){
  const t = el('text',{x, y, 'text-anchor':anchor,
    class: (hl ? 'hllab' : 'modelab') + (fire ? ' fire' : '')});
  if(fire) name = '🔥 ' + name;   // 特别火：名字前 🔥（glorysdj 2026-12-27）
  name.split(new RegExp(SIZE_TOK.source)).forEach((p,i)=>{
    const s = el('tspan', i%2 ? {'font-weight':'700'} : {});
    s.textContent = p; t.appendChild(s);
  });
  if(chip){
    // 字色一律走 .hllab/.modelab(.fire) 类（演示属性 fill 会被类规则覆盖，原先 #1f1a10 从未生效）
    svg.appendChild(t);
    const w = t.getComputedTextLength();
    const x0 = anchor==='start' ? x : x-w;
    svg.insertBefore(el('rect',{x:x0-2, y:y-9, width:w+4, height:12, rx:3,
      fill: chip===2 ? '#a6d96a' : '#f2c94c'}), t);
  } else svg.appendChild(t);
}

function xpos(v, x0, seg, ticks=TICKS){
  for(let i=0;i<ticks.length-1;i++)
    if(v<=ticks[i+1]) return x0+seg*i + seg*(v-ticks[i])/(ticks[i+1]-ticks[i]);
  return x0+seg*(ticks.length-1);
}

// grab() 顺带留 last-modified：CI 没写时间戳的文件（perf.json）靠它报新鲜度
async function grab(u){
  try{
    // no-store：浏览器 HTTP 缓存（Pages 默认 max-age=600）不再造成"刷新了但看不到新模型"
    const r = await fetch(u,{cache:'no-store'});
    return { data: r.ok ? await r.json() : null, lm: r.headers.get('last-modified') };
  }catch(e){ return { data:null, lm:null }; }
}
// 模块级可变数据："更新本模块"按钮原地重拉重绘，不重载页面
let rows=[], BRANDS={}, PERF={}, AA={};
Promise.all([
  grab('data/models.json'),
  fetch('logos/brands.json',{cache:'no-store'}).then(r=>r.json()).catch(()=>({})),
  grab('data/perf.json'),
  grab('data/meta.json'),
  grab('data/aa.json'),
]).then(async ([M,Bd,P,METAj,A])=>{
  rows = M.data || []; PERF = P.data || {}; BRANDS = Bd || {};
  // AA 智能指数（tooling/fetch_aa.py 抓 artificialanalysis.ai，按 catalog key 关联）
  (A.data && A.data.rows || []).forEach(a=>{ AA[a.key] = a; });
  // 类别切换（glorysdj 2026-12-16："除了text-gen以外的都是omni-gen，放在一起"）
  // 数据仍按模态分目录存（image-gen/video-gen/3d-gen/image-edit/stt/tts/video-upscale），页面合并成 omni 一类画
  let cat = 'text-gen';
  const inCat = r => cat==='text-gen' ? r.category==='text-gen' : r.category!=='text-gen';
  // omni task 图例可点选显隐（glorysdj 2026-12-16："不同的task图示在图上显示出来，可以点中来选择是否在图上显示"）
  const TASKCN = {'image-gen':'图像生成','video-gen':'视频生成','3d-gen':'3D 生成','image-edit':'图像编辑',
    'stt':'语音识别','tts':'语音合成','video-upscale':'视频超分','omni':'全模态'};
  // task 中文名后保留英文名（glorysdj 2026-12-16；措辞跟 glorysdj 类别清单走）
  const TASKEN = {'image-gen':'image-generation','video-gen':'video-generation','3d-gen':'3D-generation',
    'image-edit':'image-edit','stt':'STT (ASR)','tts':'TTS','video-upscale':'video-upscaling','omni':'omni'};
  const SHAPEG = {'image-gen':'○','video-gen':'▢','3d-gen':'△','image-edit':'◇','stt':'⬠','tts':'⬡','video-upscale':'✶','omni':'✦'};
  const hiddenTasks = new Set();
  let placed = [], skipped = [];
  function applyCat(){
    placed = rows.filter(r=>inCat(r) && r.totalB!=null && !hiddenTasks.has(r.category));
    skipped = rows.filter(r=>inCat(r) && r.totalB==null);
    document.getElementById('meta').textContent =
      `${placed.length} 个模型 / ${new Set(placed.map(r=>r.family)).size} 个家族` +
      (skipped.length? ` · ${skipped.length} 个无尺寸数据未上图` : '');
    document.getElementById('shape-legend').style.display = cat==='omni' ? '' : 'none';
    // omni 没有 Elo / AA 评测口径：性能谱 + AA 性能谱整段隐藏（glorysdj 2026-12-16："omni-gen里的性能谱线都去除"）
    for(const id of ['cap-score','chartwrap3','cap-aa','chartwrap4'])
      document.getElementById(id).style.display = cat==='omni' ? 'none' : '';
  }
  applyCat();
  // task 图例：每个模态一个可点 chip，点亮 = 在图上显示，点暗（划线）= 隐藏
  function buildShapeLegend(){
    const box = document.getElementById('shape-legend');
    box.innerHTML = '';
    box.appendChild(document.createTextNode('形状（点选显隐） · '));
    for(const [c,cn] of Object.entries(TASKCN)){
      const b = document.createElement('button');
      b.dataset.task = c;
      b.textContent = (SHAPEG[c]||'○')+' '+cn+' '+TASKEN[c];
      b.style.cssText = 'cursor:pointer;font:inherit;color:inherit;background:none;border:1px solid var(--grid);border-radius:9px;padding:0 7px;margin:0 2px';
      const paint = () => { const off = hiddenTasks.has(c);
        b.style.opacity = off ? '.35' : '1'; b.style.textDecoration = off ? 'line-through' : 'none'; };
      b.onclick = () => { hiddenTasks.has(c) ? hiddenTasks.delete(c) : hiddenTasks.add(c);
        paint(); applyCat(); render(mode); };
      paint(); box.appendChild(b);
    }
  }
  buildShapeLegend();

  // 数据新鲜度：优先读 CI 写的 data/meta.json，没有就退回 HTTP Last-Modified
  const stamp = (j, lm) => {
    const g = j && (j.generated || j.updated);
    const d = g ? new Date(g) : (lm ? new Date(lm) : null);
    return d && !isNaN(d) ? d : null;
  };
  const bj = d => d.toLocaleString('zh-CN', {timeZone:'Asia/Shanghai', month:'2-digit', day:'2-digit',
                                             hour:'2-digit', minute:'2-digit', hour12:false});
  // 只要一个"最后更新时间 + 更新者"（GitHub Action / Ice Bear）；超 30 小时没刷才标 late
  const fresh = (d, by) => d
    ? `最后更新 <b>${bj(d)}</b>（北京）${by?` · ${by}`:''}` +
      ((Date.now()-d)/36e5 > 30 ? ` <span class="late">（${((Date.now()-d)/864e5).toFixed(0)} 天没刷）</span>` : '')
    : '最后更新 <b>?</b>';
  const dM = stamp(METAj.data, M.lm);
  document.getElementById('genline').innerHTML = fresh(dM, METAj.data && METAj.data.by);
  // 数据指纹：回到标签页时 HEAD 比对 last-modified，变了就提示一键刷新
  window.__hsLM = { models:M.lm, meta:METAj.lm };

  // families with no brand color: stable hue hashed from the slug
  const PALETTE = ['#d94f4f','#e08214','#c9a227','#3f9d5c','#2fa39a','#3f7fc1',
                   '#6f5fc4','#c2579b','#8a6d3b','#4fae7f','#b8452e','#5b6ee1'];
  const colorOf = f => {
    const c = BRANDS[f] && BRANDS[f].color;
    // '#8a8a8a' in brands.json is a "no known brand color" placeholder, not a color
    if(c && c.toLowerCase() !== '#8a8a8a') return c;
    let h = 0; for(const ch of f) h = (h*31 + ch.charCodeAt(0)) >>> 0;
    return PALETTE[h % PALETTE.length];
  };
  // 四谱统一用家族品牌色（glorysdj 2026-12-12 定：模型色跨图一致，靠背景色区分图）。
  // fillFor 保留 (fam, chart) 签名：若哪天要回退按图染色，只改这一处。
  const fillFor = (fam, chart) => colorOf(fam);

  let mode = 'date';
  function render(mode){
  const famLatest = {};
  placed.forEach(r=>{ if(!famLatest[r.family] || (r.date||'') > famLatest[r.family]) famLatest[r.family]=r.date||''; });
  // curated families pinned on top; the rest below; both groups newest-first
  const TOP_TXT = new Set(['minimax','qwen','deepseek','glm','ant','tencent','kimi','xiaomi',
    'amazon','baidu','meituan','mistral','nanbeige','meta','nvidia','stepfun','gemma',
    'openai','llama','thinkingmachines','minicpm']);
  // omni 家族总数不多：全部家族钉独立行、不设 Other 共享带、label 不加 "Family/" 前缀
  // （glorysdj 2026-12-16："因为family不是特别多，就不要other了，都显示为具体的family"）
  const pinAll = cat!=='text-gen';
  const TOP = TOP_TXT;
  const famTop = f => pinAll || TOP.has(f);
  const CATCN = cat==='omni' ? 'Omni 生成' : '';
  const inTop = r => famTop(r.family);
  // chip codes: 1 yellow (pinned-family highlight)；绿 Flash chip 已撤（glorysdj 2026-12-27）
  const chipOf = r => (r.hl && inTop(r)) ? 1 : 0;
  // pinned families get own rows (newest first); everything else shares one
  // "Other" band 8 rows tall, labels prefixed "Family/"
  const topFams = [...new Set(placed.filter(inTop).map(r=>r.family))]
    .sort((a,b)=>(famLatest[b]||'').localeCompare(famLatest[a]||'') || a.localeCompare(b));
  // omni 纵坐标两级（glorysdj 2026-12-16："纵坐标先按任务类别（从下往上分别是STT(ASR)，TTS，omni，
  // music-generation，image-generation，image-edit，video-generation，video-upscaling，3D-generation,
  // motion, world）分，再按family分"）：自上而下取反；空类别不出带；类别内 family 最新在前。
  // 同一 family 跨类别（qwen/minimax/bytedance…）各出各的带 → 带键用 "类别::家族" 复合键。
  const CAT_UP = ['world','motion','3d-gen','video-upscale','video-gen','image-edit',
    'image-gen','music-gen','omni','tts','stt'];            // 自上而下（glorysdj 清单的倒序）
  const catsPresent = CAT_UP.filter(c => placed.some(r=>r.category===c));
  const bandKey = r => pinAll ? r.category+'::'+r.family : (famTop(r.family) ? r.family : 'other');
  const keyFam = k => { const i = k.indexOf('::'); return i < 0 ? k : k.slice(i + 2); };  // 非复合键原样返回
  const keyCat = k => k.includes('::') ? k.slice(0,k.indexOf('::')) : null;
  const fams = pinAll
    ? catsPresent.flatMap(c => topFams.filter(f=>placed.some(r=>r.category===c&&r.family===f)).map(f=>c+'::'+f))
    : (placed.some(r=>!inTop(r)) ? topFams.concat(['other']) : topFams);
  const RH = f => f==='other' ? 8*ROW : ROW;
  // omni 每个类别带首行前插一条 task 标题行（glorysdj 2026-12-16："纵坐标能显示具体是什么task的区域吗？"）
  const HDR = pinAll ? 26 : 0;                     // 两行：中文粗体 + 英文名小字
  const catStart = i => pinAll && (i===0 || keyCat(fams[i-1])!==keyCat(fams[i]));
  const cellH = i => RH(fams[i]) + (catStart(i) ? HDR : 0);
  const bandTop = i => T + fams.slice(0,i).reduce((s,_,j)=>s+cellH(j), 0);   // 单元顶（含 task 标题行）
  const rowTop = i => bandTop(i) + (catStart(i) ? HDR : 0);                  // 家族行自身顶
  const bandIdx = r => fams.indexOf(bandKey(r));
  const FAMNM = {};
  placed.forEach(r=>{ FAMNM[r.family]=r.familyName; });
  const prefOf = r => (r.familyName && r.familyName!=='Misc' && r.familyName!=='Other')
    ? r.familyName : r.label.replace(/\s*\([^)]*\)\s*$/,'').trim();
  const fullName = r => {
    const n = dispName(r);
    if (inTop(r)) return n;
    const p = prefOf(r);
    // skip the prefix when the model name already carries the family
    const strip = s => s.toLowerCase().replace(/[\s\/-]/g,'');
    return strip(n).startsWith(strip(p)) ? n : p+'/'+n;
  };
  // 宽度自适应（glorysdj 2026-12-12）：seg 按容器 clientWidth 算，四图宽 ≈ 容器宽、x 起点同列。
  // 只拉伸绘图区，字号/圆点/行高恒定；segT=(avail−L−R)/7 与 Tab3 框架图同思路、同保底总宽 1720 → 六图同宽。
  // 谱系图纵坐标只画左侧（glorysdj 2026-12-12："框架图保留两侧，谱系图放弃"）；窗口比 1720 窄走 wrap 横向滚动。
  const L=170, R=30, T=34, BOT=44, ROW=44;
  let seg=226.4031, segT=323.433, segQ=segT, spanT=segT*7;   // spanT = 3年×segT + 4季度×segQ = 7×segT
  function setSeg(){
    const span = Math.max(1720, hangshiAvail()) - L - R;   // 1720 保底与框架图同一下限，两边 L+R 不同也同宽
    segT = segQ = span/7; spanT = span;
    seg = segT*0.7;                      // 尺寸谱 10 档 span = seg×10 = spanT，与时间轴对齐
  }
  setSeg();   // 每次 render 按当前容器宽度重算 seg（resize / 切模式都经过 render）
  const yrow = i => rowTop(i) + RH(fams[i])/2;
  const xTimeAt = (r, Lb) => { const d=r.date||'2023-01';
    const y=+d.slice(0,4), mo=+(d.slice(5,7)||1), day=+(d.slice(8,10)||15);
    const frac = Math.max(0, mo-1 + (day-15)/30);
    if(y < 2026) return Lb + (y-2023)*segT + frac/12*segT;
    return Lb + 3*segT + Math.min(frac, 11.99)/3*segQ; };
  const tip=document.getElementById('tip');
  const elo = r => { const p=PERF[r.key]; return p ? (p.reasoning||p.general) : null; };
  const CN={general:'综合',reasoning:'推理',math:'数学',code:'代码',tool_calling:'工具',agents:'智能体'};
  const BN={'gpqa':'GPQA','mmlu-pro':'MMLU-Pro','swe-bench-verified':'SWE-bench',"humanity's-last-exam":'HLE'};
  const show=(ev,r)=>{
    const cfg = r.hasConfig
      ? 'config ✓' : 'config ✗';
    // 架构图随 Pages 产物发布（pages.yml 拷 categories/**/architecture.webp → web/categories/…）
    const fig = r.figure ? `<img src="categories/${r.figure}" alt="">` : '';
    const p = PERF[r.key], e = elo(r);
    const cats = p ? Object.keys(CN).filter(c=>p[c]).map(c=>`${CN[c]} ${p[c].mu}`).join(' · ') : '';
    const bench = p&&p.bench ? Object.entries(p.bench).map(([b,v])=>`${BN[b]||b} ${(v*100).toFixed(1)}%`).join(' · ') : '';
    tip.innerHTML = `<b>${fullName(r)}</b>
      <div class="row">${prefOf(r)} · ${r.moe?'MoE':'Dense'}</div>
      <div class="row">总参 ${fmtB(r.totalB)}${r.activeB?` · 激活 ${r.actApprox?'约':''}${fmtB(r.activeB)}`:''}</div>
      <div class="row">发布 ${r.date||'?'}${r.hl?(mode==='pop'?' · 家族热度Top':' · 家族最新一代'):''}</div>
      ${e?`<div class="row">Elo（${p.reasoning?'reasoning':'general'}）${e.mu}（CI ${e.lo}–${e.hi} · ${e.games}局）</div>`:''}
      ${AA[r.key]?`<div class="row">AA 智能指数 ${AA[r.key].idx}${AA[r.key].idxMin?`（最低 effort ${AA[r.key].idxMin}）`:''}${AA[r.key].ctx?` · 上下文 ${AA[r.key].ctx>=1e6?(AA[r.key].ctx/1e6).toFixed(1)+'M':Math.round(AA[r.key].ctx/1000)+'k'}`:''}</div>`:''}
      ${cats?`<div class="row">${cats}</div>`:''}
      ${bench?`<div class="row">${bench}</div>`:''}
      <div class="row">${statsLine(r)}</div>
      <div class="row">${cfg} ·<a href="https://github.com/glorysdj/hangshi/blob/main/categories/${r.category}/${r.path}" target="_blank">模型目录</a></div>${fig}`;
    tip.style.display='block'; move(ev);
  };
  const move=ev=>{
    const x=Math.min(ev.clientX+14, innerWidth-320), y=Math.min(ev.clientY+14, innerHeight-260);
    tip.style.left=x+'px'; tip.style.top=y+'px';
  };
  for(const axis of ['size','time']) drawAxis(mode, axis);
  if(cat==='text-gen'){ drawScore(); drawAA(); }   // omni 隐藏性能谱/AA 谱（glorysdj 2026-12-16），不画省开销

  function drawAxis(mode, axis){
  const TK = cat==='text-gen' ? TICKS : TICKS_IMG;   // 都是 11 刻度 10 档 → seg 公式不变、与时间轴等宽
  const span = axis==='size' ? seg*(TK.length-1) : spanT;
  const W = L+span+R, H = T + fams.reduce((s,_,i)=>s+cellH(i),0) + BOT;
  const svg = document.getElementById(axis==='size'?'chart':'chart-time');
  svg.innerHTML='';
  svg.setAttribute('width',W); svg.setAttribute('height',H);
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const xOf = axis==='size'
    ? r => xpos(Math.min(r.totalB, TK[TK.length-1]), L, seg, TK)
    : r => xTimeAt(r, L);
  if(axis==='size') document.getElementById('cap-size').textContent =
    cat==='text-gen' ? '尺寸谱 · 横轴 = 总参数（0B→3T 等距刻度）· 色系 = 家族品牌色（四图一致）'
                     : `尺寸谱 · 横轴 = 总参数（0B→90B 分段刻度 · ${CATCN}模型）· 色系 = 家族品牌色（四图一致）`;
  // gridlines + ticks
  const ticks = axis==='size'
    ? TK.map((t,i)=>({x:L+seg*i, lab: t>=1000? (t/1000)+'T' : t+'B'}))
    : Array.from({length:3},(_,i)=>({x:L+segT*i, lab:String(23+i)}))   // 23/24/25; '26' omitted (overlaps 26Q1)
        .concat(Array.from({length:4},(_,i)=>({x:L+3*segT+i*segQ, lab:'26Q'+(i+1)})))
        .concat([{x:L+spanT, lab:'27'}]);
  ticks.forEach(({x,lab})=>{
    svg.appendChild(el('line',{x1:x,y1:T-10,x2:x,y2:H-BOT+6,stroke:'var(--grid)'}));
    if(!lab) return;
    const tx=el('text',{x, y:H-BOT+22, 'text-anchor':'middle', class:'tick'});
    tx.textContent=lab; svg.appendChild(tx);
    const tt=el('text',{x, y:T-18, 'text-anchor':'middle', class:'tick'});
    tt.textContent=lab; svg.appendChild(tt);
  });
  // family rows（omni 两级纵坐标：类别交替底色 + 类别间分隔线 + 行名带形状 glyph；text-gen 维持逐行交替）
  fams.forEach((f,i)=>{
    const y=yrow(i), h=RH(f);
    const shade = pinAll ? catsPresent.indexOf(keyCat(f))%2===0 : i%2===0;
    if(shade) svg.appendChild(el('rect',{x:L-6,y:bandTop(i)+1,width:W-L-R+12,height:h-2+(catStart(i)?HDR:0),fill:'var(--grid)',opacity:.35}));
    if(catStart(i)){   // task 标题行：中文 + 英文名 + 该类别模型数（x 列与家族名/计数对齐）
      const c0=keyCat(f);
      const ht=el('text',{x:L-14,y:bandTop(i)+11,'text-anchor':'end',class:'catlab'});
      ht.textContent=(SHAPEG[c0]||'')+' '+(TASKCN[c0]||c0); svg.appendChild(ht);
      const he=el('text',{x:L-14,y:bandTop(i)+23,'text-anchor':'end',class:'caten'});
      he.textContent=TASKEN[c0]||c0; svg.appendChild(he);
      const hc=el('text',{x:10,y:bandTop(i)+HDR/2+4,class:'famc'});
      hc.textContent=placed.filter(r=>r.category===c0).length; svg.appendChild(hc);
    }
    if(pinAll && i>0 && keyCat(fams[i-1])!==keyCat(f))
      svg.appendChild(el('line',{x1:L-46,y1:bandTop(i),x2:L+span,y2:bandTop(i),stroke:'var(--axis)','stroke-opacity':.5}));
    const fam = keyFam(f), b = BRANDS[fam];
    if(b&&b.logo) svg.appendChild(el('image',{href:'logos/'+b.logo,x:L-32,y:y-8,width:16,height:16}));
    const ft=el('text',{x:b&&b.logo?L-40:L-14,y:y+4,'text-anchor':'end',class:'fam'});
    ft.textContent=(pinAll ? (SHAPEG[keyCat(f)]||'')+' ' : '') + (FAMNM[fam]||famName(fam)); svg.appendChild(ft);
    const c=el('text',{x:10,y:y+4,class:'famc'});
    c.textContent=placed.filter(r=> f==='other' ? !inTop(r) : pinAll ? bandKey(r)===f : r.family===f).length; svg.appendChild(c);
  });
  // baseline (right edge)
  svg.appendChild(el('line',{x1:L+span,y1:T-10,x2:L+span,y2:H-BOT+6,stroke:'var(--axis)'}));

  // highlight: each family's latest generation (date mode) or hottest models,
  // never for models released more than 3 months ago
  const isoD = d => d.toISOString().slice(0,10);
  const CUTOFF = isoD(new Date(Date.now() - 90*864e5));
  const byFam0 = {};
  placed.forEach(r => (byFam0[r.family] ??= []).push(r));
  placed.forEach(r => r.hl = false);
  const pop = r => (r.stats && (r.stats.downloads30d || r.stats.downloadsTotal))
                 || (r.stats && r.stats.likes ? r.stats.likes * 1000 : 0);
  Object.values(byFam0).forEach(list => {
    let cand;
    if(mode === 'pop'){
      cand = list.filter(r => pop(r) > 0 && (r.date||'0') >= CUTOFF)
                 .sort((a, b) => pop(b) - pop(a));
    } else {
      const latest = list.map(r => r.date||'').sort().pop();
      const genStart = latest ? isoD(new Date(new Date(latest).getTime() - 45*864e5)) : '9999';
      cand = list.filter(r => (r.date||'0') >= CUTOFF && r.date >= genStart)
                 .sort((a, b) => b.date.localeCompare(a.date));
    }
    const acc = [];
    for(const r of cand){
      if(acc.length >= (mode === 'pop' ? 3 : 6)) break;
      // same-size (±30%) within a family: the label goes on the newest generation
      const dup = acc.find(a => Math.abs(a.totalB - r.totalB) /
                                Math.max(a.totalB, r.totalB) < 0.30);
      if(dup){
        if((r.date||'') > (dup.date||'')){   // newer takes over the slot
          dup.hl = false; acc[acc.indexOf(dup)] = r; r.hl = true;
        }
        continue;
      }
      acc.push(r); r.hl = true;
    }
  });

  // jitter within family rows: pick the lane whose previous mark is farthest
  // away, taking each mark's actual radius into account (time axis varies)
  const szfOf = r => axis==='time'
    ? Math.min(2.2, Math.max(0.5, Math.sqrt(Math.min(r.totalB,TK[TK.length-1]))/Math.sqrt(TK[TK.length-1]/10)))
    : 1;   // 分母随类别尺寸轴走: 文本 3000/10=300, 图像视频 90/10=9
  const byFam={};
  placed.forEach(r=>{ (byFam[bandKey(r)]??=[]).push(r); });   // omni：复合键，同家族跨类别各自分组
  const laneAssign = (list, band)=>{
    const yi = bandIdx(list[0]);
    const nL = band ? 14 : 3;
    const xs = new Map(list.map(r=>[r, xOf(r)]));
    list.sort((a,b)=>xs.get(a)-xs.get(b));
    const lastX=Array(nL).fill(-99), lastF=Array(nL).fill(0);
    list.forEach(r=>{
      const x=xs.get(r), f=szfOf(r);
      r.mr = f*(r.hl? 7.5 : 6);
      let lv=0, best=-1e9;
      for(let k=0;k<nL;k++){
        const gap = x - lastX[k] - (f+lastF[k])*9;
        if(gap>best){ best=gap; lv=k; }
      }
      lastX[lv]=x; lastF[lv]=f;
      r.level=lv; r.dx=x;
      r.dy = band ? rowTop(yi)+12+lv*24 : yrow(yi) + (lv-1)*11;
    });
  };
  // pinned families: lanes within their own row; the Other band picks lanes
  // globally across all its models so marks from different families stagger
  Object.entries(byFam).forEach(([fam,list])=>{ if(famTop(keyFam(fam))) laneAssign(list, false); });
  const bandModels = placed.filter(r=>!inTop(r));
  if(bandModels.length) laneAssign(bandModels, true);

  // z-order: oldest/dimmest first, highlights last on top
  const drawOrder = [...placed].sort((a,b)=>{
    const rank = r => r.hl ? 2 : 1;
    return rank(a)-rank(b) || (a.date||'').localeCompare(b.date||'');
  });
  drawOrder.forEach(r=>{
    const fill = fillFor(r.family, axis==='size'?'size':'time');
    // on the time axis, mark AREA is proportional to total params (sqrt scaling)
    const szf = szfOf(r);
    // one shape for all models (MoE is told apart by the -AxxB in its name)
    const m=marker(r,r.dx,r.dy,(r.hl ? 7.5 : 6)*szf,{fill,stroke:'var(--surface-1)','stroke-width':2});
    // config 缺失：保住家族色（整圈降透明度会让同家族颜色看起来不一致），改虚线描边标记
    if(!r.hasConfig){ m.setAttribute('stroke','var(--text-secondary)');
      m.setAttribute('stroke-width','1.4'); m.setAttribute('stroke-dasharray','2.6 2.2'); }
    if(r.hl) svg.appendChild(el('circle',{cx:r.dx,cy:r.dy,r:12*szf,fill:'none',stroke:'var(--text-secondary)','stroke-width':1,'stroke-opacity':.5}));
    svg.appendChild(m);
    const hit=el('circle',{cx:r.dx,cy:r.dy,r: Math.max(13, 10*szf+3),fill:'transparent'});
    hit.addEventListener('mouseenter',ev=>show(ev,r));
    hit.addEventListener('mousemove',move);
    hit.addEventListener('mouseleave',()=>tip.style.display='none');
    svg.appendChild(hit);
  });

  // direct labels (drawn last, above everything): canonical names via dispName()
  // every model gets a label: highlights first (chip+bold), then plain small ones
  const placedRects = [];   // label boxes claimed so far
  const rightEdge = L + span;
  // 全局两遍贪心：先放全部 hl（新→旧），再放全部普通标签（新→旧）。
  // 旧版外层按家族分组，hl 优先只在家族内生效——后处理家族的 hl 会压过先处理家族的普通标签
  // （2026Q4 右缘挤在一起时实测重叠 2 对）。glorysdj 2026-12-12 "全员标注零重叠"修复。
  const items = placed.map(r=>({r, name: fullName(r), fi: bandIdx(r)}));
  const marksCache = {};
  const marksOf = fi => marksCache[fi] ??= placed.filter(m0=>bandIdx(m0)===fi)
                         .map(m0=>({x:m0.dx, y:m0.dy, mr:m0.mr||7.5, self:m0}));
  const byDate = (a,b)=>(b.r.date||'').localeCompare(a.date||'');
  [items.filter(o=>o.r.hl).sort(byDate), items.filter(o=>!o.r.hl).sort(byDate)]
    .forEach(list=>list.forEach(({r,name,fi})=>{
    const marks = marksOf(fi);
          const dy = r.dy, dx = r.dx;
          const band = fams[fi]==='other';
          const chip = chipOf(r);
          const fire = !!(r.stats && (r.stats.likes||0) >= FIRE_LIKES);
          const w = (r.hl ? name.length*6.8 + 8 : name.length*5.7 + 5) + (chip?6:0) + (fire?14:0);  // 14 ≈ "🔥 " 渲染宽
          // candidates ordered by distance from the dot: right first, then left, then up/down
          // the Other band searches a much wider field (it is 8 rows tall)
          const oyL = band ? [0,-13,13,-26,26,-39,39,-52,52,-65,65] : [0,-13,13,-26,26];
          const stL = band ? [0,20,45,75,110,150] : [0,20,45,75];
          const cand = [];
          for(const [sx,anchor] of [[10,'start'],[-10,'end']])
            for(const oy of oyL)
              for(const step of stL)
                cand.push({x: dx + sx + (sx>0? step : -step), y: dy + oy + 3.5,
                           anchor, d: Math.abs(sx+ (sx>0?step:-step)) + Math.abs(oy)});
          cand.sort((a,b)=>a.d-b.d);
          const hh = r.hl ? [9,3] : [7.5,2.5];
          const rectOf = c => c.anchor==='end'
            ? [c.x-w, c.y-hh[0], c.x, c.y+hh[1]] : [c.x, c.y-hh[0], c.x+w, c.y+hh[1]];
          const fits = c => {                       // in-bounds & clear of other labels
            if(c.anchor==='start' && c.x + w > rightEdge + 14) return false;
            if(c.anchor==='end'   && c.x - w < L - 60) return false;
            const [x0,y0,x1,y1] = rectOf(c);
            if(y0 < rowTop(fi) - 4 || y1 > rowTop(fi) + RH(fams[fi]) + 6) return false;
            return !placedRects.some(q=>q[2]>x0-4 && q[0]<x1+4 && q[3]>y0-2 && q[1]<y1+2);
          };
          const marksClear = c => {
            const [x0,y0,x1,y1] = rectOf(c);
            return !marks.some(m=>{
              if(m.self===r) return false;
              const mrr=m.mr+2;
              return m.x+mrr > x0-4 && m.x-mrr < x1+4 && m.y+mrr > y0-2 && m.y-mrr < y1+2;
            });
          };
          const clean = c => fits(c) && marksClear(c);
          let best = cand.find(clean);
          // fallback (all rows; glorysdj 2026-12-12 全员标注): labels must stay apart
          // from each other, but may cross over other models' dots — showing beats hiding
          if(!best) best = cand.find(c=>fits(c));
          // last resort: wider search field, still label-vs-label clean
          if(!best){
            const wide=[];
            for(const [sx,anchor] of [[10,'start'],[-10,'end']])
              for(const oy of [0,-13,13,-26,26,-39,39,-52,52,-65,65])
                for(const step of [0,20,45,75,110,150,190,230])
                  wide.push({x: dx + sx + (sx>0? step : -step), y: dy + oy + 3.5,
                             anchor, d: Math.abs(sx+(sx>0?step:-step)) + Math.abs(oy)});
            wide.sort((a,b)=>a.d-b.d);
            best = wide.find(c=>fits(c));
          }
          // no clean slot: hl labels always place (forced right/left), but
          // plain labels are dropped — newer ones claimed the slots first
          if(!best){
            if(!r.hl) return;
            // forced hl label: still try several spots to dodge other labels
            const cands=[];
            for(const sx of [10,28,50]){ cands.push([dx+sx,'start']); cands.push([dx-sx,'end']); }
            for(const [cx,anchor] of cands){
              for(const oy of [0,-13,13,-26,26,-39,39,-52,52]){
                const c={x:cx, y:dy+oy+3.5, anchor};
                const [bx0,by0,bx1,by1] = rectOf(c);
                if(bx0 < L-60 || bx1 > rightEdge+14) continue;
                if(by0 < rowTop(fi)-4 || by1 > rowTop(fi)+RH(fams[fi])+6) continue;
                if(placedRects.some(q=>q[2]>bx0-4 && q[0]<bx1+4 && q[3]>by0-2 && q[1]<by1+2)) continue;
                best = c; break;
              }
              if(best) break;
            }
            if(!best){
              // 带内塞不下（窄容器保底 1600 时会发生）：允许纵向逃出家族带，仍彼此避让
              // （2026-12-16 修：原先避让条件误写成 q[1]>by1+2，等于几乎不避让；并加宽搜索场）
              scan: for(const oy of [0,-13,13,-26,26,-39,39,-52,52,-65,65,-78,78,-91,91,-104,104,-117,117,-130,130,-143,143,-156,156])
                for(const sx of [10,28,50,75,100,130,170,210,260,320])
                  for(const [ox,anchor] of [[sx,'start'],[-sx,'end']]){
                    const c={x:dx+ox, y:dy+oy+3.5, anchor};
                    const [bx0,by0,bx1,by1]=rectOf(c);
                    if(bx0 < L-60 || bx1 > rightEdge+14) continue;
                    if(by0 < T+2 || by1 > H-BOT+10) continue;
                    if(placedRects.some(q=>q[2]>bx0-4 && q[0]<bx1+4 && q[3]>by0-2 && q[1]<by1+2)) continue;
                    best = c; break scan;
                  }
            }
            if(!best){ best = {x: dx+10, y: dy+3.5, anchor:'start'};
              if(best.x + w > rightEdge + 14) best = {x: dx-10, y: dy+3.5, anchor:'end'}; }
          }
          const [x0,y0,x1,y1] = rectOf(best);
          placedRects.push([x0,y0,x1,y1]);
          // leader line from the marker to the label edge
          const tx = best.anchor === 'start' ? x0 : x1, ty = (y0+y1)/2;
          const vdx = tx-dx, vdy = ty-dy, len = Math.hypot(vdx, vdy);
          if(len > 20){
            svg.appendChild(el('line',{
              x1: dx + vdx/len*(r.mr+4), y1: dy + vdy/len*(r.mr+4),
              x2: tx - vdx/len*3,  y2: ty - vdy/len*3,
              stroke:'var(--text-secondary)','stroke-width':1,'stroke-opacity':.5}));
          }
          addLabel(svg, name, best.x, best.y, best.anchor, r.hl, chip, fire);
    }));

  // table view (built once, from the size-axis pass)
  if(axis==='size'){
  const t=document.createElement('table');
  t.innerHTML='<tr><th>模型</th><th>家族</th><th>发布</th><th class="num">总参</th><th class="num">激活</th><th>类型</th><th class="num">热度</th><th class="num">综合Elo</th><th class="num">推理</th><th class="num">代码</th><th>config</th></tr>'+
    placed.sort((a,b)=>a.family.localeCompare(b.family)||(b.date||'').localeCompare(a.date||''))
      .map(r=>`<tr><td>${fullName(r)}${r.hl?' ★':''}</td><td>${prefOf(r)}</td><td>${r.date||'?'}</td><td class="num">${fmtB(r.totalB)}</td><td class="num">${r.activeB?(r.actApprox?'~':'')+fmtB(r.activeB):'—'}</td><td>${r.moe?'MoE':'Dense'}</td><td class="num">${statsShort(r)}</td><td class="num">${(PERF[r.key]&&PERF[r.key].general)?PERF[r.key].general.mu:'—'}</td><td class="num">${(PERF[r.key]&&PERF[r.key].reasoning)?PERF[r.key].reasoning.mu:'—'}</td><td class="num">${(PERF[r.key]&&PERF[r.key].code)?PERF[r.key].code.mu:'—'}</td><td>${r.hasConfig?'✓':'✗'}</td></tr>`).join('');
  const tb=document.getElementById('table'); tb.innerHTML=''; tb.appendChild(t);   // 先清空再挂：render 会重跑（模式切换/resize），别叠表
  }  // end table-if
  }  // end drawAxis

  // 全员标注放置器（性能谱/AA 谱共用；时间/尺寸谱有自己的带行版）：
  // glorysdj 2026-12-12 要求图上尽量都显示模型名。hl 点先占位（粗体+chip），
  // 其余按新→旧排队；标签彼此绝不重叠，第一遍躲开其它点，躲不开也画（显示优先），
  // 全撞才放弃——只有普通标签会被放弃，hl 必画。
  function placeLabels(svg, pts, X0, X1, Y0, Y1){
    const rects=[];
    pts.slice().sort((a,b)=>(b.self.hl?1:0)-(a.self.hl?1:0) ||
                            (b.self.date||'').localeCompare(a.self.date||''))
      .forEach(p=>{
        const r=p.self, name=fullName(r), chip=chipOf(r);
        const fire=!!(r.stats&&(r.stats.likes||0)>=FIRE_LIKES);
        const w=(r.hl ? name.length*6.8+8 : name.length*5.7+5)+(chip?6:0)+(fire?14:0);
        const cand=[];
        for(const [sx,anchor] of [[10,'start'],[-10,'end']])
          for(const oy of [0,-13,13,-26,26,-39,39,-52,52])
            for(const step of [0,20,45,75,110,150])
              cand.push({x:p.x+sx+(sx>0?step:-step), y:p.y+oy+3.5, anchor,
                         d:Math.abs(sx+step)+Math.abs(oy)});
        cand.sort((a,b)=>a.d-b.d);
        const hh = r.hl ? [9,3] : [7.5,2.5];
        const rectOf = c => c.anchor==='end'
          ? [c.x-w, c.y-hh[0], c.x, c.y+hh[1]] : [c.x, c.y-hh[0], c.x+w, c.y+hh[1]];
        const fits = c => {
          const [x0,y0,x1,y1]=rectOf(c);
          if(x1>X1 || x0<X0 || y0<Y0 || y1>Y1) return false;
          return !rects.some(q=>q[2]>x0-4 && q[0]<x1+4 && q[3]>y0-2 && q[1]<y1+2);
        };
        const marksClear = c => {
          const [x0,y0,x1,y1]=rectOf(c);
          return !pts.some(m=>m===p ? false :
            m.x+m.mr+2>x0-4 && m.x-m.mr-2<x1+4 && m.y+m.mr+2>y0-2 && m.y-m.mr-2<y1+2);
        };
        let best = cand.find(c=>fits(c)&&marksClear(c)) || cand.find(fits);
        if(!best){
          if(!r.hl) return;
          best = (p.x+10+w<=X1) ? {x:p.x+10, y:p.y+3.5, anchor:'start'}
                                : {x:p.x-10, y:p.y+3.5, anchor:'end'};
        }
        const [x0,y0,x1,y1]=rectOf(best);
        rects.push([x0,y0,x1,y1]);
        const tx=best.anchor==='start'?x0:x1, ty=(y0+y1)/2;
        const vdx=tx-p.x, vdy=ty-p.y, len=Math.hypot(vdx,vdy);
        if(len>20) svg.appendChild(el('line',{x1:p.x+vdx/len*(p.mr+4), y1:p.y+vdy/len*(p.mr+4),
          x2:tx-vdx/len*3, y2:ty-vdy/len*3,
          stroke:'var(--text-secondary)','stroke-width':1,'stroke-opacity':.5}));
        addLabel(svg,name,best.x,best.y,best.anchor,r.hl,chip,fire);
      });
  }

  // third chart: y = llm-stats composite Elo (general), x = release time
  function drawScore(){
    const svg=document.getElementById('chart-score');
    svg.innerHTML='';
    const scored = placed.filter(r=>elo(r));
    const L2=170, R=30, T=20, B=44, HH=420;   // L2=170: 与时间谱 x 起点对齐，四图同宽
    const W=L2+spanT+R, H=T+HH+B;
    svg.setAttribute('width',W); svg.setAttribute('height',H);
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
    if(!scored.length){
      // 只有 text-gen 会走到这（omni 模式两段整体隐藏、不画）：同宽同高占位，图对齐不破
      document.getElementById('cap-score').textContent = '性能谱 · llm-stats Elo 数据缺失（perf.json 为空）';
      const t=el('text',{x:L2+spanT/2,y:T+HH/2,'text-anchor':'middle',class:'fam'});
      t.textContent = '暂无 Elo 数据';
      svg.appendChild(t);
      return;
    }
    document.getElementById('cap-score').textContent =
      `性能谱 · 纵轴 = llm-stats 推理 Elo（reasoning 类别，缺失用 general，mu ± 95% CI）· 横轴 = 发布时间 · ` +
      `图示面积 ∝ 总参数量 · 色系 = 家族品牌色（四图一致） · 已收录 ${scored.length}/${placed.length}（其余暂无分数）`;
    const mus=scored.map(r=>elo(r).mu);
    const yMin=Math.floor(Math.min(...mus)-3), yMax=Math.ceil(Math.max(...mus)+3);
    const yOf=s=> T + (yMax-s)/(yMax-yMin)*HH;
    for(let v=Math.ceil(yMin/10)*10; v<=yMax; v+=10){
      const y=yOf(v);
      svg.appendChild(el('line',{x1:L2,y1:y,x2:L2+spanT,y2:y,stroke:'var(--grid)'}));
      const t=el('text',{x:L2-8,y:y+3.5,'text-anchor':'end',class:'tick'});
      t.textContent=v; svg.appendChild(t);
    }
    const xt=Array.from({length:3},(_,i)=>({x:L2+segT*i, lab:String(23+i)}))
      .concat(Array.from({length:4},(_,i)=>({x:L2+3*segT+i*segQ, lab:'26Q'+(i+1)})))
      .concat([{x:L2+spanT, lab:'27'}]);
    xt.forEach(({x,lab})=>{
      svg.appendChild(el('line',{x1:x,y1:T,x2:x,y2:T+HH,stroke:'var(--grid)'}));
      const t=el('text',{x,y:T+HH+22,'text-anchor':'middle',class:'tick'});
      t.textContent=lab; svg.appendChild(t);
    });
    const TMAX = cat==='text-gen' ? 3000 : 90;   // 分母随类别尺寸轴走，小模型圆不至于缩成点
    const szf=r=>Math.min(2.2, Math.max(0.5, Math.sqrt(Math.min(r.totalB,TMAX))/Math.sqrt(TMAX/10)));
    const spots=[];
    [...scored].sort((a,b)=>xTimeAt(a,L2)-xTimeAt(b,L2) || elo(b).mu-elo(a).mu)
      .forEach(r=>{
        const f=szf(r); r.smr=f*(r.hl?7.5:6);
        const x=xTimeAt(r,L2), y0=yOf(elo(r).mu);
        r.sx=x; r.sy=y0;
        for(const [ox,oy] of [[0,0],[0,-12],[0,12],[0,-24],[0,24],[-9,0],[9,0],[-9,-12],[9,12]]){
          if(y0+oy < T+4 || y0+oy > T+HH-4) continue;
          if(spots.some(p=>Math.hypot(p.x-x-ox, p.y-y0-oy) < p.mr+r.smr+2)) continue;
          r.sx=x+ox; r.sy=y0+oy; break;
        }
        spots.push({x:r.sx,y:r.sy,mr:r.smr});
      });
    // 95% CI error bars under the marks
    scored.forEach(r=>{
      const e=elo(r);
      svg.appendChild(el('line',{x1:r.sx,y1:yOf(e.hi),x2:r.sx,y2:yOf(e.lo),
        stroke:'#8a8a8a','stroke-width':2,'stroke-opacity':.3}));
    });
    [...scored].sort((a,b)=>(a.hl?1:0)-(b.hl?1:0)).forEach(r=>{
      const fill=fillFor(r.family,'score');
      const f=szf(r);
      const m=marker(r,r.sx,r.sy,(r.hl?7.5:6)*f,{fill,
        stroke:'var(--surface-1)','stroke-width':2});
      if(!r.hasConfig){ m.setAttribute('stroke','var(--text-secondary)');
        m.setAttribute('stroke-width','1.4'); m.setAttribute('stroke-dasharray','2.6 2.2'); }
      if(r.hl) svg.appendChild(el('circle',{cx:r.sx,cy:r.sy,r:12*f,fill:'none',
        stroke:'var(--text-secondary)','stroke-width':1,'stroke-opacity':.5}));
      svg.appendChild(m);
      const hit=el('circle',{cx:r.sx,cy:r.sy,r:Math.max(13,10*f+3),fill:'transparent'});
      hit.addEventListener('mouseenter',ev=>show(ev,r));
      hit.addEventListener('mousemove',move);
      hit.addEventListener('mouseleave',()=>tip.style.display='none');
      svg.appendChild(hit);
    });
    // labels: 全员标注，避让放置（见 placeLabels）
    placeLabels(svg, scored.map(r=>({x:r.sx,y:r.sy,mr:r.smr,self:r})),
                L2-6, L2+spanT+14, T+2, T+HH+8);
  }  // end drawScore

  // fourth chart: y = Artificial Analysis Intelligence Index (web/data/aa.json)
  function drawAA(){
    const svg=document.getElementById('chart-aa');
    svg.innerHTML='';
    const scored = placed.filter(r=>AA[r.key] && AA[r.key].idx!=null);
    const dA = stamp(A.data, A.lm);
    const L2=170, R=30, T=20, B=44, HH=420;   // L2=170: 与时间谱 x 起点对齐，四图同宽
    const W=L2+spanT+R, H=T+HH+B;
    svg.setAttribute('width',W); svg.setAttribute('height',H);
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
    if(!scored.length){   // aa.json 缺失/为空（omni 模式两段整体隐藏、不画）：留标题 + 同宽同高占位
      document.getElementById('cap-aa').textContent =
        'AA 性能谱 · Artificial Analysis 数据缺失（aa.json 为空）' +
        (A.data ? `（AA 数据 ${dA?bj(dA):'?'} · ${A.data.by||''}）` : '');
      const t=el('text',{x:L2+spanT/2,y:T+HH/2,'text-anchor':'middle',class:'fam'});
      t.textContent = '暂无 AA 智能指数';
      svg.appendChild(t);
      return;
    }
    document.getElementById('cap-aa').textContent =
      `AA 性能谱 · 纵轴 = Artificial Analysis 智能指数（默认 effort，细灰线 = 最低 effort）· 横轴 = 发布时间 · ` +
      `图示面积 ∝ 总参数量 · 色系 = 家族品牌色（四图一致） · 已收录 ${scored.length}/${placed.length}（其余 AA 未评测）` +
      (A.data ? ` · AA 数据 ${dA?bj(dA):'?'}（${A.data.by||''}）` : '');
    const mus=scored.map(r=>AA[r.key].idx);
    const yMin=Math.floor(Math.min(...mus)-3), yMax=Math.ceil(Math.max(...mus)+3);
    const yOf=s=> T + (yMax-s)/(yMax-yMin)*HH;
    const step=(yMax-yMin)>50?10:5;
    for(let v=Math.ceil(yMin/step)*step; v<=yMax; v+=step){
      const y=yOf(v);
      svg.appendChild(el('line',{x1:L2,y1:y,x2:L2+spanT,y2:y,stroke:'var(--grid)'}));
      const t=el('text',{x:L2-8,y:y+3.5,'text-anchor':'end',class:'tick'});
      t.textContent=v; svg.appendChild(t);
    }
    const xt=Array.from({length:3},(_,i)=>({x:L2+segT*i, lab:String(23+i)}))
      .concat(Array.from({length:4},(_,i)=>({x:L2+3*segT+i*segQ, lab:'26Q'+(i+1)})))
      .concat([{x:L2+spanT, lab:'27'}]);
    xt.forEach(({x,lab})=>{
      svg.appendChild(el('line',{x1:x,y1:T,x2:x,y2:T+HH,stroke:'var(--grid)'}));
      const t=el('text',{x,y:T+HH+22,'text-anchor':'middle',class:'tick'});
      t.textContent=lab; svg.appendChild(t);
    });
    const TMAX = cat==='text-gen' ? 3000 : 90;   // 分母随类别尺寸轴走，小模型圆不至于缩成点
    const szf=r=>Math.min(2.2, Math.max(0.5, Math.sqrt(Math.min(r.totalB,TMAX))/Math.sqrt(TMAX/10)));
    const spots=[];
    [...scored].sort((a,b)=>xTimeAt(a,L2)-xTimeAt(b,L2) || AA[b.key].idx-AA[a.key].idx)
      .forEach(r=>{
        const f=szf(r); r.amr=f*(r.hl?7.5:6);
        const x=xTimeAt(r,L2), y0=yOf(AA[r.key].idx);
        r.ax=x; r.ay=y0;
        for(const [ox,oy] of [[0,0],[0,-12],[0,12],[0,-24],[0,24],[-9,0],[9,0],[-9,-12],[9,12]]){
          if(y0+oy < T+4 || y0+oy > T+HH-4) continue;
          if(spots.some(p=>Math.hypot(p.x-x-ox, p.y-y0-oy) < p.mr+r.amr+2)) continue;
          r.ax=x+ox; r.ay=y0+oy; break;
        }
        spots.push({x:r.ax,y:r.ay,mr:r.amr});
      });
    // effort span: default effort down to lowest effort (only where AA gives the range)
    scored.forEach(r=>{
      const a=AA[r.key];
      if(a.idxMin!=null && a.idxMin<a.idx)
        svg.appendChild(el('line',{x1:r.ax,y1:yOf(a.idx),x2:r.ax,y2:yOf(a.idxMin),
          stroke:'#8a8a8a','stroke-width':2,'stroke-opacity':.3}));
    });
    [...scored].sort((a,b)=>(a.hl?1:0)-(b.hl?1:0)).forEach(r=>{
      const fill=fillFor(r.family,'aa');
      const f=szf(r);
      const m=marker(r,r.ax,r.ay,(r.hl?7.5:6)*f,{fill,
        stroke:'var(--surface-1)','stroke-width':2});
      if(!r.hasConfig){ m.setAttribute('stroke','var(--text-secondary)');
        m.setAttribute('stroke-width','1.4'); m.setAttribute('stroke-dasharray','2.6 2.2'); }
      if(r.hl) svg.appendChild(el('circle',{cx:r.ax,cy:r.ay,r:12*f,fill:'none',
        stroke:'var(--text-secondary)','stroke-width':1,'stroke-opacity':.5}));
      svg.appendChild(m);
      const hit=el('circle',{cx:r.ax,cy:r.ay,r:Math.max(13,10*f+3),fill:'transparent'});
      hit.addEventListener('mouseenter',ev=>show(ev,r));
      hit.addEventListener('mousemove',move);
      hit.addEventListener('mouseleave',()=>tip.style.display='none');
      svg.appendChild(hit);
    });
    // labels: 全员标注，避让放置（见 placeLabels）
    placeLabels(svg, scored.map(r=>({x:r.ax,y:r.ay,mr:r.amr,self:r})),
                L2-6, L2+spanT+14, T+2, T+HH+8);
  }  // end drawAA
  }  // end render

  const bD=document.getElementById('m-date'), bP=document.getElementById('m-pop');
  const legend=document.getElementById('hl-legend');
  function setMode(m){
    mode = m;
    bD.classList.toggle('on', m==='date'); bP.classList.toggle('on', m==='pop');
    legend.textContent = m==='pop' ? '高亮 = 家族热度Top3（3 个月内）' : '高亮 = 家族最新一代（3 个月内）';
    render(m);
  }
  bD.onclick=()=>setMode('date'); bP.onclick=()=>setMode('pop');
  // 类别切换：text-gen 与 omni-gen 两键（glorysdj 2026-12-16："除了text-gen以外的都是omni-gen，放在一起"）——换行集后四图整体重画
  const CATBTNS={'c-text':'text-gen','c-omni':'omni'};
  function setCat(c){
    if(cat===c) return;
    cat = c;
    for(const [id,v] of Object.entries(CATBTNS))
      document.getElementById(id).classList.toggle('on', v===c);
    applyCat();
    render(mode);
  }
  for(const [id,v] of Object.entries(CATBTNS))
    document.getElementById(id).onclick=()=>setCat(v);
  setMode(location.hash==='#pop' ? 'pop' : 'date');
  // 容器宽度变了 → 重算 seg 重画整图（防抖 200ms；render 内部先 setSeg）
  let rzT; addEventListener('resize',()=>{ clearTimeout(rzT); rzT=setTimeout(()=>render(mode),200); });

  // "更新本模块"：只重拉谱系图的数据并重绘四谱 + 表格 + 时间戳，不动其它 tab，也不重载页面。
  // 所有 fetch 均 cache:'no-store'，拿到的必是 GitHub Pages 上最新版。
  window.__refreshCharts = async (onStep)=>{
    const step = async (lab,frac,fn)=>{ onStep&&onStep(lab,frac); return fn(); };
    const M  = await step('models.json…',.15, ()=>grab('data/models.json'));
    const P  = await step('perf.json…',.35, ()=>grab('data/perf.json'));
    const A  = await step('aa.json…',.55, ()=>grab('data/aa.json'));
    const MJ = await step('meta.json…',.7, ()=>grab('data/meta.json'));
    const Bd = await step('brands.json…',.85, ()=>fetch('logos/brands.json',{cache:'no-store'}).then(r=>r.json()).catch(()=>({})));
    rows = M.data || []; PERF = P.data || {}; BRANDS = Bd || {};
    AA = {}; (A.data && A.data.rows || []).forEach(a=>{ AA[a.key] = a; });
    document.getElementById('genline').innerHTML = fresh(stamp(MJ.data, M.lm), MJ.data && MJ.data.by);
    if(window.__hsLM){ window.__hsLM.models = M.lm; window.__hsLM.meta = MJ.lm; }
    applyCat();
    render(mode);
    onStep&&onStep('已更新 ✓',1);
  };
});

const FAM={ant:'Ant (Ling)',kimi:'Kimi/Moonshot',glm:'GLM',tencent:'Tencent',openai:'OpenAI',llama:'Llama',liquid:'Liquid AI',misc:'其它',community:'社区',meituan:'LongCat',stepfun:'StepFun',jetbrains:'JetBrains'};
const famName=f=>FAM[f]||f[0].toUpperCase()+f.slice(1);
const fmtB=v=>v>=1000?(v/1000).toFixed(v%1000?1:0)+'T':(v<10&&v%1?v.toFixed(1):Math.round(v))+'B';
const dash=s=>s.replace(/\s+/g,'-');
// canonical display name: Dense -> Name-Size, MoE -> Name-Size-AActive, no dupes
function dispName(r){
  const lab=r.label;
  if(/E\d+(\.\d+)?B/.test(lab)) return dash(lab.replace(/\s*\(\s*(E\d+(?:\.\d+)?B)\s*\)$/,'$1'));
  let s=dash(lab.replace(/\s*\([^)]*\)\s*$/,'').trim());
  if(r.totalB==null) return s;
  const tb=fmtB(r.totalB), esc=tb.replace('.','\\.');
  const hasTot=new RegExp('(^|-)'+esc+'\\b','i').test(s);
  const actStr=r.activeB?'A'+fmtB(r.activeB):null;
  const hasAct=actStr&&new RegExp('(-)'+actStr.replace('.','\\.')+'\\b','i').test(s);
  if(!hasTot){
    // strip stray size tokens (keep '8x22B' style family tokens: experts x per-expert),
    // and expert-count tokens like '16E'
    s=s.replace(/(?<![xX])[-\s]\d+(?:\.\d+)?[BT]\b/g,'')
       .replace(/[-\s]\d+E\b/g,'')
       .replace(/-{2,}/g,'-').replace(/-$/,'');
    s+='-'+tb;
  }
  if(actStr && !hasAct) s+='-'+actStr;
  return s;
}
const fmtN=v=>v>=1e6?(v/1e6).toFixed(1)+'M':v>=1e3?(v/1e3).toFixed(1)+'k':String(v??0);
const statsLine=r=>!r.stats?'热度 —':r.stats.downloads30d!=null
  ?`下载 ${fmtN(r.stats.downloads30d)}/30日 · 赞 ${fmtN(r.stats.likes||0)}`
  :r.stats.downloadsTotal!=null
  ?`下载 ${fmtN(r.stats.downloadsTotal)}（累计） · 星 ${fmtN(r.stats.stars||0)}`:'热度 —';
const statsShort=r=>!r.stats?'—':r.stats.downloads30d!=null?fmtN(r.stats.downloads30d)+'/30d'
  :r.stats.downloadsTotal!=null?fmtN(r.stats.downloadsTotal):'—';
