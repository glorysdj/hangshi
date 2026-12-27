// refresh.js — 由 tooling 拆分自旧单页 web/charts.html（glorysdj 2026-12-27 分页面改版）。
// 「更新」按钮 + 数据指纹提示（原 s6，各页共用；按钮/元素缺失时自然空转）。
// 分 tab 一键更新（glorysdj 2026-12-21）：四个 tab 各带「更新本模块」按钮，点击只重拉该模块
// JSON 并整块重绘（所有 fetch 均 cache:'no-store'，绕过浏览器 HTTP 缓存），进度走按钮文案 + 进度条。
// 切回本标签页时 HEAD 比对 models/meta 的 last-modified，发现新部署弹右下角提示条，点它 = 依次更新全部模块。
// 修的是"页面开着 → CI/手动刷新上线 → 切 tab 不重拉数据 → 新模型看不到"这一层。
(function(){
  const MODS = [
    ['charts','fl-charts', ()=>window.__refreshCharts],
    ['frames','fl-frames', ()=>window.__initFrames],
    ['agents','fl-agents', ()=>window.__initAgents],
    ['ana','fl-ana',       ()=>window.__initAna  ],
  ];
  const busy = {};
  const barOf = b => { const s = b && b.nextElementSibling; return s && s.matches('.rf-prog') ? s.querySelector('i') : null; };
  // 重绘本模块（不生成数据）。base/span 把重绘进度并入整体流程条（链 0→.5、重绘 .5→1）；
  // base>0 表示由 fetchNew 调起，文案复位归 fetchNew。返回是否成功。
  async function doRefresh(key, base=0, span=1, doneText='✓ 已更新'){
    const m = MODS.find(x=>x[0]===key); if(!m || busy[key]) return false;
    const btn = document.getElementById(m[1]);
    const bar = barOf(btn);
    const fn = m[2]();
    if(typeof fn !== 'function'){ location.reload(); return false; }   // 模块函数缺失兜底
    busy[key] = true; btn.disabled = true;
    const set = (msg,frac)=>{ btn.textContent = msg; if(bar) bar.style.width = Math.round((base+(frac||0)*span)*100)+'%'; };
    let ok = false;
    try{ await fn((msg,frac)=>set('重绘 '+msg,frac)); ok = true; }catch(e){ ok = false; }
    if(ok) set(doneText,base+span); else set('✗ 更新失败，点此重试',0);
    busy[key] = false; btn.disabled = false;
    if(!base) setTimeout(()=>{ btn.textContent = '更新'; if(bar) bar.style.width = '0'; }, ok?1600:3000);
    return ok;
  }

  // ---- 「更新」按钮：优先本机模式（同源 refresh-server 真跑脚本链，逐步进度）；
  // 探测不到（线上 Pages）回退 Cloudflare Worker → update-models workflow。
  const RF_BACKEND = (window.__RF_BACKEND||'').replace(/\/+$/,'');
  const RF_KEY = window.__RF_KEY||'';
  // 本地模式：本机起 tooling/refresh-server/server.py 即自动启用——
  // 「更新」直接触发本机脚本链（POST /local/refresh），轮询 /local/status 逐步显示链路进度，跑完只重绘本模块。
  // 探测顺序：同源 → 本机常见端口 8090/8021（glorysdj 常用 8021 托管站点）；
  // 所以 Pages 页面上也能直连本机服务（服务端开 CORS；浏览器视 127.0.0.1 为可信源，https 页可 fetch）。
  // 全部探测不到（本机没起服务）才走上面的 Cloudflare Worker 方案，两边零配置。
  let LB = null;  // 本机后端基址：'' = 同源；null = 没探到
  const LOCAL_READY = (async()=>{
    const cands = [''];
    for(const p of [8090,8021]) cands.push('http://127.0.0.1:'+p,'http://localhost:'+p);
    for(const b of cands){
      try{
        const j = await fetch(b+'/local/status',{cache:'no-store'}).then(r=>r.ok?r.json():null);
        if(j && j.service==='hangshi-refresh-local'){ LB=b; break; }
      }catch(e){}
    }
  })();
  const flOn = {};
  const sleep = ms => new Promise(r=>setTimeout(r,ms));
  async function lmOf(u){ try{ const r=await fetch(u,{method:'HEAD',cache:'no-store'});
    return r.headers.get('last-modified'); }catch(e){ return null; } }
  async function fetchNew(key){
    const m = MODS.find(x=>x[0]===key); if(!m) return;
    const btn = document.getElementById('fl-'+key);
    const bar = barOf(btn);
    const set = (msg,frac)=>{ btn.textContent=msg; if(bar) bar.style.width=Math.round((frac||0)*100)+'%'; };
    if(flOn[key]) return;
    await LOCAL_READY;
    if(LB===null && (!RF_BACKEND || !RF_KEY)){ set('✗ 后台未配置：本机起 refresh-server(8090) 后重开本页',0);
      setTimeout(()=>{ btn.textContent='更新'; },3500); return; }
    flOn[key]=true; btn.disabled=true;
    if(LB!==null){
      try{
        set('触发后台更新…',.03);
        let d={};
        try{ d = await fetch(LB+'/local/refresh',{method:'POST',
              headers:{'Content-Type':'application/json'},
              body:JSON.stringify({module:key,key:RF_KEY})}).then(r=>r.json()); }catch(e){}
        if(!d.ok){ set('✗ 后台未响应，点此重试',0);
          setTimeout(()=>{ btn.textContent='更新'; if(bar) bar.style.width='0'; },2500); return; }
        const t0=Date.now(), LIMIT=30*60e3;
        set(d.already?'后台正在更新，等待…':'✓ 已启动，脚本链运行中…',.05);
        while(Date.now()-t0<LIMIT){
          await sleep(8e3);
          const mins=(Date.now()-t0)/6e4;
          const st=await fetch(LB+'/local/status',{cache:'no-store'}).then(r=>r.json()).catch(()=>({}));
          if(st.status==='completed'){
            const ok = await doRefresh(key,.5,.5,'完成 ✓');
            if(!ok){ setTimeout(()=>{ btn.textContent='更新'; if(bar) bar.style.width='0'; },3000); return; }
            setTimeout(()=>{ btn.textContent='更新'; if(bar) bar.style.width='0'; },2500);
            return;
          }
          if(st.status==='failed'){ set('✗ 后台更新失败，见服务日志',0);
            setTimeout(()=>{ btn.textContent='更新'; if(bar) bar.style.width='0'; },4000); return; }
          // 链路进度：完成步数/总步数 + 当前步骤中文名，链条占条的前半段（重绘占后一半）
          const steps = st.steps||[], tot = st.total||steps.length||1;
          const doneN = steps.filter(s=>s.state==='done').length;
          const cur = steps.find(s=>s.state==='running') || steps.find(s=>s.state==='pending');
          set(`更新中 ${doneN}/${tot}·${cur?(cur.label||cur.script):'收尾'}（${mins.toFixed(1)}m）`, .05+doneN/tot*.4);
        }
        set('✗ 等了 30 分钟没等到，看服务日志',0);
      } finally { flOn[key]=false; btn.disabled=false; }
      return;
    }
    try{
      const old = await lmOf('data/models.json');
      const pre = await fetch(RF_BACKEND+'/status').then(r=>r.json()).catch(()=>({}));
      set('触发后台生成…',.05);
      let d={};
      try{ d = await fetch(RF_BACKEND+'/dispatch',{method:'POST',
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify({key:RF_KEY})}).then(r=>r.json()); }catch(e){}
      if(!d.ok){ set('✗ 触发失败，点此重试',0);
        setTimeout(()=>{ btn.textContent='更新'; if(bar) bar.style.width='0'; },2500); return; }
      const t0=Date.now(), LIMIT=20*60e3;
      set(d.already?'后台正在生成，等待…':'✓ 已排队，生成中…',.08);
      // 认出「我们这一轮」run：dispatch 不返回 run_id，用触发前快照的 run_id 差值判定
      let mine = (pre.run_id && (pre.status==='in_progress'||pre.status==='queued')) ? pre.run_id : null;
      while(Date.now()-t0<LIMIT){
        await sleep(20e3);
        const mins=(Date.now()-t0)/6e4;
        const st=await fetch(RF_BACKEND+'/status').then(r=>r.json()).catch(()=>({}));
        if(!mine && st.run_id && st.run_id!==pre.run_id) mine=st.run_id;
        if(mine && st.run_id===mine && st.status==='completed'){
          // Actions 结束后 Pages 部署约 30–90s：再 HEAD 轮询 models.json 4×30s
          for(let k=0;k<4;k++){
            await sleep(30e3);
            const lm=await lmOf('data/models.json');
            if(lm && old && lm!==old){
              set('✓ 新数据上线，重绘本模块…',.5);
              const ok = await doRefresh(key,.5,.5,'完成 ✓');
              if(!ok){ setTimeout(()=>{ btn.textContent='更新'; if(bar) bar.style.width='0'; },3000); return; }
              setTimeout(()=>{ btn.textContent='更新'; if(bar) bar.style.width='0'; },2500);
              return;
            }
            set('部署收尾中…',.48);
          }
          if(st.conclusion==='success'){ set('✓ 已是最新（本次生成无数据变化）',1);
            setTimeout(()=>{ btn.textContent='更新'; if(bar) bar.style.width='0'; },4000); }
          else set('✗ 后台运行失败，见 Actions',0);
          return;
        }
        set(`生成中（已 ${mins.toFixed(1)} 分钟）…`, Math.min(.88,.08+mins/15*.8));
      }
      set('✗ 等了 20 分钟没等到，稍后再试或看 Actions',0);
    } finally { flOn[key]=false; btn.disabled=false; }
  }
  ['charts','frames','agents','ana'].forEach(k=>{
    const b=document.getElementById('fl-'+k); if(b) b.onclick=()=>fetchNew(k);
  });

  const toast = document.getElementById('refresh-toast');
  const urls=['data/models.json','data/meta.json'], keys=['models','meta'];
  let notified=false;
  async function check(){
    if(notified||document.visibilityState!=='visible'||!window.__hsLM) return;
    try{
      const rs=await Promise.all(urls.map(u=>fetch(u,{method:'HEAD',cache:'no-store'})));
      if(rs.some((r,i)=>{ const lm=r.headers.get('last-modified'), old=window.__hsLM[keys[i]];
                           return lm&&old&&lm!==old; })){
        notified=true; toast.style.display='block';
      }
    }catch(e){}
  }
  toast.onclick = async ()=>{
    toast.style.display='none';
    if(!window.__refreshCharts||!window.__initFrames||!window.__initAgents||!window.__initAna){ location.reload(); return; }
    for(const m of MODS) await doRefresh(m[0]);
  };
  document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') setTimeout(check,800); });
})();
