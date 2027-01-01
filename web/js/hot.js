// 周热点简报（主页区块；data/hot.json 由 tooling/gen_hot_data.py 每周日 CI 生成）
// 照 home.json 渲染模式：fetch no-store → 顶部生成时间/窗口/状态统计 → 六列各 ~10 条。
// zh 翻译（glorysdj 2026-12-31）：hn/ph/x_hot 有 zh 时中文主行、英文原文次行小字；
// 有 it.desc 的条目（gh_trending/producthunt）主行=名称原样、次行小字=desc 的 zh（缺 zh 用原 desc）。
(async()=>{
  const meta=document.getElementById('hotmeta'), grid=document.getElementById('hotgrid');
  if(!meta||!grid) return;
  let HOT=null;
  try{ HOT=await fetch('data/hot.json',{cache:'no-store'}).then(r=>r.json()); }catch(e){}
  if(!HOT||!Array.isArray(HOT.sources)){
    meta.textContent='hot.json 加载失败 —— 先跑 python3 -I tooling/gen_hot_data.py'; return;
  }
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const ST={ok:['正常','#3f9d5c'],blocked:['受限','#e08214'],unavailable:['不可用','#8a8a8a']};
  const okN=HOT.sources.filter(s=>s.status==='ok').length;
  meta.innerHTML=`统计窗口 近 ${HOT.window_days||7} 天 · 生成 `
    +`${new Date(HOT.generated).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}（北京）`
    +` · ${okN}/${HOT.sources.length} 源正常`;
  for(const s of HOT.sources){
    const col=document.createElement('div');
    col.className='hotcol'+(s.status==='ok'?'':' dim');
    const st=ST[s.status]||['未知','#8a8a8a'];
    const n=(s.items||[]).length;
    let inner=`<h3><i style="background:${st[1]}"></i>${esc(s.name)}`
      +`<span style="font:inherit;font-size:10.5px;color:${st[1]}">${st[0]}${n?` · ${n} 条`:''}</span></h3>`;
    if(s.status==='ok'){
      inner+=`<p class="hn2">${esc(s.note)}</p><ol>`;
      for(const it of (s.items||[]).slice(0,10)){
        const head=it.desc?it.title:(it.zh||it.title);
        const sub=it.desc?(it.zh||it.desc):(it.zh?it.title:'');
        inner+=`<li><a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(head)}</a>`
          +(sub?`<span class="hz">${esc(sub)}</span>`:'')
          +`<span class="hm">${esc(it.meta)}${it.ts?` · ${esc(it.ts)}`:''}</span></li>`;
      }
      inner+='</ol>';
    }else{
      inner+=`<p class="hnote">${esc(s.note)}</p>`;   // blocked / unavailable：灰显 note
    }
    col.innerHTML=inner;
    grid.appendChild(col);
  }
  // ⚡ LLM 推理技术热点：hot.json 的 inference_watch（gen_hot_data.py 关键词主题聚合，
  // 确定性口径可核对）；无数据（旧 hot.json/全没命中）整块保持隐藏。
  const iwwrap=document.getElementById('infwatchwrap'), iw=document.getElementById('infwatch');
  const W=HOT.inference_watch;
  if(iwwrap&&iw&&W&&Array.isArray(W.themes)&&W.themes.length){
    const note=document.getElementById('infwatch-note');
    if(note) note.textContent=W.note||'';
    let h='';
    for(const t of W.themes){
      h+=`<div class="theme"><b>${esc(t.name)} <span class="cnt">${t.items.length} 条</span></b><ol>`;
      for(const it of t.items.slice(0,8))
        h+=`<li><span class="src">${esc(it.src)}</span>`
          +`<a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.zh||it.title)}</a>`
          +(it.zh?`<span class="hz">${esc(it.title)}</span>`:'')
          +`<span class="hm">${esc(it.meta)}${it.ts?` · ${esc(it.ts)}`:''}</span></li>`;
      h+='</ol></div>';
    }
    iw.innerHTML=h;
    iwwrap.style.display='';
  }
})();
