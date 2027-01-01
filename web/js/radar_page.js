// 推理技术雷达独立页（web/radar.html）—— 首页雷达板块的全量版：热榜 + 八技术族 Top ≤10
// 数据同首页：web/data/radar.json（每周一由 Ice Bear 在仓库外生成提交，站内只消费不抓取）
// schema 增量（相对首页 PR#19 版）：top[] 新增 abs（≤400 字符英文摘要节选）/ zh（中文译名）/ note（一行中文解读）；
// hot[] 新增 zh/note。全部可缺 —— 无 zh 时英文标题当主标题，无 note/abs 不显对应块。
// schema 增量（2027-01 双语补全版）：唯一条目新增 pid（首现 id）+ zh_abs（≤120 字中文摘要译文）；
// 跨族重复条目缩为占位 {pid,title,src,date,dup_of}，dup_of="<族名>#<该族 top 内 0-based 序号>"。
// 占位条目渲染成浅色一行索引（↳ 与 <族名> 第 N 条重复 · <中文标题>），锚链接跳首次出现条目
// （唯一条目 id="pid-<pid>"，N 显示为 1-based）；唯一条目摘要块先中文译文 zh_abs 再英文原文。
// pid/zh_abs/dup_of 全部可缺：老数据（无 pid/zh_abs、无占位）页面照常工作，解析失败只降级不报错。
// 加载照 radar.js/hot.js：fetch no-store + try/catch；404/坏 → 页头提示，导航/搜索/正文整块隐藏。
// 搜索：实时按 title/zh/note/abs 大小写不敏感过滤全部条目，显示命中数，清空恢复，无结果空态。
// 全站规矩：无「更新」按钮，更新时间随数据刷新。
(async()=>{
  const meta=document.getElementById('rmeta'), nav=document.getElementById('rnav'),
        body=document.getElementById('rbody'), srow=document.getElementById('rsearchrow'),
        search=document.getElementById('rsearch'), hit=document.getElementById('rhit'),
        empty=document.getElementById('rempty');
  if(!meta||!nav||!body) return;
  let R=null;
  try{ const r=await fetch('data/radar.json',{cache:'no-store'}); if(r.ok) R=await r.json(); }catch(e){}
  if(!R||!Array.isArray(R.families)){
    meta.textContent='radar.json 加载失败 —— 等每周一的数据提交（web/data/radar.json）';
    nav.style.display='none'; body.style.display='none';
    if(srow) srow.style.display='none';
    return;
  }
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  // ---- 页头：数据更新时间（北京时间，照 radar.js；缺失/不可解析 → 未知）+ 统计行 ----
  const ts=Date.parse(R.updated_utc);
  const bj=Number.isFinite(ts)?new Date(ts).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'未知';
  const S=R.stats||{};
  const stat=[['arXiv',S.arxiv],['HF',S.hf],['去重',S.dedup]]
    .filter(x=>Number.isFinite(x[1])).map(x=>x[0]+' '+x[1]);
  meta.innerHTML='数据更新 <b>'+esc(bj)+'</b>（北京）'
    +(stat.length?' · '+esc(stat[0])+(stat[1]?' + '+esc(stat[1]):'')+(stat[2]?' → '+esc(stat[2]):''):'')
    +' · 窗口 '+(Number.isFinite(R.window_days)?esc(R.window_days):'—')+' 天 · 每周一更新';
  // ---- 来源徽记：arxiv → 📄 · hf → 🤗 · arxiv+hf → 两个都显；未知 src 原样显 ----
  const srclab=s=>{ const parts=[];
    if(String(s).includes('arxiv')) parts.push('📄 arXiv');
    if(String(s).includes('hf')) parts.push('🤗 HF');
    return parts.length?parts.join(' · '):esc(s); };
  // ---- 条目公共部分：note 行 / meta 行 / abs 折叠；缺啥不显啥 ----
  const noteH=t=>t.note?'<p class="rdnote">'+esc(t.note)+'</p>':'';
  const metaH=t=>{ const up=Number(t.up);
    return '<div class="rdmeta">'+esc(t.date||'')
      +(t.src?' · '+srclab(t.src):'')
      +(Number.isFinite(up)&&up>0?' · <span class="rd-up">▲'+up+'</span>':'')
      +(t.gh?' · <a class="rd-code" href="'+esc(t.gh)+'" target="_blank" rel="noopener" title="代码仓库">[code]</a>':'')
      +'</div>'; };
  // 摘要块：有 zh_abs 先中文译文（标题「摘要」），英文原文跟下小字；只有 abs 走老样式「原文摘要节选」
  const absH=t=>{ const zh=String(t.zh_abs||'').trim(), en=String(t.abs||'').trim();
    if(!zh&&!en) return '';
    return '<details class="rdabs"><summary>'+(zh?'摘要':'原文摘要节选')+'</summary>'
      +(zh?'<p class="rd-abszh">'+esc(zh)+'</p>':'')
      +(en?'<p class="rd-absen">'+esc(en)+'</p>':'')
      +'</details>'; };
  // 搜索匹配源：title/zh/note/abs 合并小写（数据可信度低的内容一律 esc，data-q 属性也 esc）
  const qAttr=t=>esc([t.title,t.zh,t.note,t.abs].filter(Boolean).join(' ').toLowerCase());
  // ---- 热榜区块：hot[] 按数组序渲染（生成端已按 ▲ 排好）；空 → 整块隐藏 ----
  const hots=(Array.isArray(R.hot)?R.hot:[]).filter(h=>h&&h.title);
  if(hots.length){
    const sec=document.createElement('section'); sec.className='rdsec'; sec.id='hot';
    sec.innerHTML='<h2 class="cap" style="border-left-color:var(--hot-red)">🔥 本期热榜<span class="rd-count">本周 '+hots.length+' 条</span></h2>'
      +'<div class="rdlist">'+hots.map((h,i)=>
        '<div class="rditem" data-q="'+qAttr(h)+'">'
        +'<div class="rdmain"><span class="rd-rank">'+(i+1)+'</span> '
        +(h.url?'<a href="'+esc(h.url)+'" target="_blank" rel="noopener">'+esc(h.zh||h.title)+'</a>':esc(h.zh||h.title))+'</div>'
        +(h.zh?'<div class="rden">'+esc(h.title)+'</div>':'')
        +noteH(h)
        +metaH(h)
        +(Array.isArray(h.fams)&&h.fams.length?'<div class="rd-fams">'+h.fams.filter(Boolean).map(f=>'<span class="rd-fam">'+esc(f)+'</span>').join('')+'</div>':'')
        +absH(h)
        +'</div>').join('')+'</div>';
    body.appendChild(sec);
  }
  // ---- 跨族重复占位行：dup_of="<族名>#<0-based 序号>" 解析回首现条目 → 锚链接跳它；解析失败仍显浅色一行（无链接）----
  const famByName=Object.create(null);
  R.families.forEach(f=>{ if(f&&f.name&&!(f.name in famByName)) famByName[f.name]=f; });
  const dupRowH=t=>{
    const s=String(t.dup_of), h=s.lastIndexOf('#');
    const fam=h>0?s.slice(0,h):s, n=h>0?parseInt(s.slice(h+1),10):NaN;
    const tgt=Number.isFinite(n)&&famByName[fam]&&Array.isArray(famByName[fam].top)?famByName[fam].top[n]:null;
    const anchor=tgt&&tgt.pid?'pid-'+tgt.pid:'';      // 锚点只认首现条目自己挂的 id，拼不出就不链接
    const zh=(tgt&&tgt.zh)||'';
    const lab='↳ 与 '+fam+' 第 '+(Number.isFinite(n)?n+1:'?')+' 条重复'+(zh?' · '+zh:(t.title?' · '+t.title:''));
    const q=esc([t.title,zh].filter(Boolean).join(' ').toLowerCase());  // 占位行按 title（+首现中文标题）参与搜索
    return '<div class="rditem rd-dup" data-q="'+q+'">'
      +(anchor?'<a href="#'+esc(anchor)+'" title="跳到首次上榜条目">'+esc(lab)+'</a>':esc(lab))
      +'</div>';
  };
  // ---- 八技术族区块：族名 + 本周篇数 + 环比箭头（照首页：仅 delta 存在且 ≠0 才显）+ Top ≤10 ----
  R.families.forEach((f,fi)=>{
    if(!f||!f.name) return;
    const top=(Array.isArray(f.top)?f.top:[]).filter(t=>t&&t.title).slice(0,10);
    const d=Number(f.delta);
    const arrow=Number.isFinite(d)&&d!==0
      ?'<span class="rd-delta" style="color:'+(d>0?'#3f9d5c':'var(--hot-red)')+'">'+(d>0?'↑+'+d:'↓'+Math.abs(d))+'</span>':'';
    const sec=document.createElement('section'); sec.className='rdsec'; sec.id='fam'+fi;
    let inner='<h2 class="cap">'+esc(f.name)
      +'<span class="rd-count">本周 '+esc(f.count??'—')+' 篇</span>'+arrow+'</h2>';
    if(!top.length){
      inner+='<p class="rd-empty-in">本周无上榜条目</p>';
    }else{
      inner+='<div class="rdlist">'+top.map(t=>{
        if(t.dup_of) return dupRowH(t);   // 占位条目：一行索引，不渲染 note/abs
        return '<div class="rditem"'+(t.pid?' id="pid-'+esc(t.pid)+'"':'')+' data-q="'+qAttr(t)+'">'
          +'<div class="rdmain">'
          +(t.url?'<a href="'+esc(t.url)+'" target="_blank" rel="noopener">'+esc(t.zh||t.title)+'</a>':esc(t.zh||t.title))+'</div>'
          +(t.zh?'<div class="rden">'+esc(t.title)+'</div>':'')
          +noteH(t)+metaH(t)+absH(t)
          +'</div>';
      }).join('')+'</div>';
    }
    sec.innerHTML=inner;
    body.appendChild(sec);
    // 锚点导航 chip（空族也给入口，点进去有「本周无上榜条目」文案）
    const a=document.createElement('a'); a.href='#fam'+fi; a.textContent=f.name;
    nav.appendChild(a);
  });
  // ---- 实时搜索：按 data-q 过滤全部 .rditem；命中数显在搜索框旁；族内 0 命中整区隐藏；全空态 ----
  const items=()=>Array.from(body.querySelectorAll('.rditem'));
  function doSearch(){
    const q=(search.value||'').trim().toLowerCase();
    let shown=0;
    for(const it of items()){
      const ok=!q||it.dataset.q.includes(q);
      it.style.display=ok?'':'none';
      if(ok) shown++;
    }
    for(const sec of body.querySelectorAll('.rdsec')){
      const its=sec.querySelectorAll('.rditem');
      sec.style.display=(its.length&&Array.from(its).every(x=>x.style.display==='none'))?'none':'';
    }
    // #rempty 的 CSS 默认 display:none → 显隐必须写死 display，置空串会落回 CSS 隐藏
    if(q){ hit.textContent='命中 '+shown+' 条'; empty.style.display=shown?'':'block'; }
    else{ hit.textContent=''; empty.style.display='none'; }
  }
  if(search) search.addEventListener('input',doSearch);
})();
