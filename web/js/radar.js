// 推理技术雷达（主页区块；web/data/radar.json 每周一由 Ice Bear 在仓库外生成提交，站内只消费不抓取）
// 照 hot.js 渲染模式：fetch no-store → meta（更新时间/窗口/统计）→ 本期热榜小条（hot 按 ▲ 排序取前 5）
// → 八技术族卡片（本周篇数 + 环比箭头 + Top 5 论文）。优雅降级：文件 404/坏 → meta 提示；
// 某族缺 top → 卡内空态文案；hot 空 → 热榜条整块保持隐藏；up/gh/prev/delta 缺 → 只不显对应部分。
// schema 增量（2027-01 双语补全版）：top[] 跨族重复条目为占位 {pid,title,src,date,dup_of}（dup_of="<族名>#<0-based 序号>"）
// → 只渲染浅色一行「↳ 同 <族名>·第 N 条」（N 显示 1-based），pid 在就拼 radar.html#pid-<pid> 跳独立页锚点；
// 唯一条目多 pid/zh_abs（摘要译文只在独立页显，板块不显 details）。字段全可缺，老数据照常渲染。
// 全站规矩：无「更新」按钮，更新时间随数据刷新。
(async()=>{
  const meta=document.getElementById('radarmeta'), hotbar=document.getElementById('radarhot'),
        grid=document.getElementById('radargrid');
  if(!meta||!hotbar||!grid) return;
  let R=null;
  try{ const r=await fetch('data/radar.json',{cache:'no-store'}); if(r.ok) R=await r.json(); }catch(e){}
  if(!R||!Array.isArray(R.families)){
    meta.textContent='radar.json 加载失败 —— 等每周一的数据提交（web/data/radar.json）'; return;
  }
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  // 北京时间（updatelog/hot.js 同款）；updated_utc 缺失/不可解析 → 显「未知」，绝不编时间
  const ts=Date.parse(R.updated_utc);
  const bj=Number.isFinite(ts)?new Date(ts).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'未知';
  const S=R.stats||{};
  const stat=[['arxiv',S.arxiv],['hf',S.hf],['dedup',S.dedup],['lex',S.lex]]
    .filter(x=>Number.isFinite(x[1])).map(x=>x[0]+' '+x[1]).join(' · ');
  meta.innerHTML='数据更新 <b>'+esc(bj)+'</b>（北京）· 统计窗口 近 '
    +(Number.isFinite(R.window_days)?esc(R.window_days):'—')+' 天'
    +(stat?' · '+esc(stat):'')+' · 每周一更新';
  // ---- 本期热榜小条：hot[] 按 ▲（up）降序取前 5；为空 → 整条保持隐藏不报错 ----
  const hots=(Array.isArray(R.hot)?R.hot:[]).filter(h=>h&&h.title)
    .slice().sort((a,b)=>(Number(b.up)||0)-(Number(a.up)||0)).slice(0,5);
  if(hots.length){
    hotbar.style.display='';
    hotbar.innerHTML='<h3>🔥 本期热榜</h3><ol>'+hots.map((h,i)=>{
      const up=Number(h.up);
      const fams=(Array.isArray(h.fams)?h.fams:[]).filter(Boolean);
      return '<li><span class="rd-rank">'+(i+1)+'</span> '
        +(h.url?'<a href="'+esc(h.url)+'" target="_blank" rel="noopener">'+esc(h.zh||h.title)+'</a>':esc(h.zh||h.title))
        +(Number.isFinite(up)&&up>0?'<span class="rd-up">▲'+up+'</span>':'')
        +(h.gh?'<a class="rd-code" href="'+esc(h.gh)+'" target="_blank" rel="noopener" title="代码仓库">[code]</a>':'')
        +(fams.length?'<span class="rd-fams">'+fams.map(f=>'<span class="rd-fam">'+esc(f)+'</span>').join('')+'</span>':'')
        +'</li>';
    }).join('')+'</ol>';
  }
  // ---- 技术族卡片：款式复用 .hotcol（周热点简报同款描边卡）；环比箭头只在 delta 存在且 ≠0 时显 ----
  for(const f of R.families){
    if(!f||!f.name) continue;
    const card=document.createElement('div'); card.className='hotcol';
    const d=Number(f.delta);
    const arrow=Number.isFinite(d)&&d!==0
      ?'<span class="rd-delta" style="color:'+(d>0?'#3f9d5c':'var(--hot-red)')+'">'+(d>0?'↑+'+d:'↓'+Math.abs(d))+'</span>':'';
    let inner='<h3>'+esc(f.name)
      +'<span style="font:inherit;font-size:10.5px;color:var(--text-secondary)">本周 '+esc(f.count??'—')+' 篇</span>'+arrow+'</h3>';
    const top=Array.isArray(f.top)?f.top.filter(t=>t&&t.title):[];
    if(!top.length){
      inner+='<p class="hn2">本周无上榜条目</p>';
    }else{
      inner+='<ol>'+top.slice(0,5).map(t=>{
        if(t.dup_of){   // 跨族重复占位：浅色一行索引，能拼锚点就链到独立页
          const s=String(t.dup_of), h=s.lastIndexOf('#');
          const fam=h>0?s.slice(0,h):s, n=h>0?parseInt(s.slice(h+1),10):NaN;
          const lab='↳ 同 '+fam+(Number.isFinite(n)?'·第 '+(n+1)+' 条':'');
          const href=t.pid?'radar.html#pid-'+esc(String(t.pid)):'';
          return '<li class="rd-dupline">'+(href?'<a href="'+href+'" title="跳到雷达页首次上榜条目">'+esc(lab)+'</a>':esc(lab))+'</li>';
        }
        const up=Number(t.up);
        return '<li>'
          +(t.url?'<a href="'+esc(t.url)+'" target="_blank" rel="noopener">'+esc(t.zh||t.title)+'</a>':esc(t.zh||t.title))
          +(String(t.src||'').includes('hf')&&Number.isFinite(up)&&up>0?'<span class="rd-up">▲'+up+'</span>':'')
          +(t.gh?'<a class="rd-code" href="'+esc(t.gh)+'" target="_blank" rel="noopener" title="代码仓库">[code]</a>':'')
          +'<span class="hm">'+esc(t.date||'')+(t.src?' · '+esc(t.src):'')+'</span></li>';
      }).join('')+'</ol>';
    }
    card.innerHTML=inner;
    grid.appendChild(card);
  }
  if(!grid.childElementCount) meta.innerHTML+=' · 本期无族数据';
})();
