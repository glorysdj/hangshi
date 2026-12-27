// analysis.js — 由 tooling 拆分自旧单页 web/charts.html（glorysdj 2026-12-27 分页面改版）。
// 框架分析模块（原 s5，自启动 __initAna）。
/* ============ Tab 4 · 框架分析（data/frame_analysis.json）============
   每个入库框架一张卡片，固定五块：roadmap / RFC 讨论 / release 时间 /
   release feature / 热门技术讨论。releases、rfc、hot 由 tooling/gen_frame_analysis.py
   自动抓 GitHub API；roadmap 与 features 人工整理，只认仓库明文。
   未生成 / 未整理的块一律标 ?（.fq），不猜。框架逐个添加。*/
window.__initAna = async function(onStep){
const esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const q = s => `<span class="fq">${esc(s)}</span>`;
const box = document.getElementById('fa-cards');
box.innerHTML = '';   // 刷新 = 整块重跑：卡片先清掉再重建，防重复追加
let D;
if(onStep) onStep('frame_analysis.json…',.2);
try { D = await fetch('data/frame_analysis.json',{cache:'no-store'}).then(r=>r.json()); }
catch(e){ box.innerHTML = '<div class="fa-hint">frame_analysis.json 未生成：先运行 <code>tooling/gen_frame_analysis.py &lt;owner/repo&gt;</code></div>'; throw e; }

// 新鲜度行（同其它 tab：最后更新（北京）+ 更新者，超 30h 标 late）
const g = D.generated ? new Date(D.generated) : null;
document.getElementById('genline-ana').innerHTML = g
  ? '最后更新 <b>' + g.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}) + '</b>（北京）'
    + (D.by?' · '+esc(D.by):'')
    + ((Date.now()-g)/36e5>30?` <span class="late">（${((Date.now()-g)/864e5).toFixed(0)} 天没刷）</span>`:'')
  : '最后更新 <b>?</b>';

if(onStep) onStep('渲染卡片…',.6);
if(!D.frameworks || !D.frameworks.length){
  box.innerHTML = '<div class="fa-hint">尚未指定框架。指定 <code>owner/repo</code> 后运行 '
    + '<code>python3 -I tooling/gen_frame_analysis.py &lt;owner/repo&gt;</code> 即自动填入 '
    + 'release 时间 / RFC 候选 / 热门技术讨论三块；roadmap 与 release feature 由 Ice Bear 人工整理后入库。'
    + '一个框架一张卡片，逐个添加。</div>';
  return;
}

// roadmap 五季热力图：行=SIG 主题，列=季度，格=完成/条目数，色深=条目数
function roadmapChart(st){
  if(!st || !st.matrix || !st.matrix.length) return '';
  const AX=st.axis||[], Q=st.quarters||[], M=st.matrix;
  const LW=120, CW=64, CH=30, GAP=4, RH=CH+GAP, TOP=28, BOT=54, RW=46;
  const W=LW+AX.length*CW+RW, H=TOP+M.length*RH+BOT;
  const bucket=t => t>=9?5 : t>=7?4 : t>=5?3 : t>=3?2 : 1;
  const cellX=i => LW+i*CW+2, cellW=CW-4;
  let s=`<svg class="rm" viewBox="0 0 ${W} ${H}" role="img" aria-label="季度 roadmap 热力矩阵：主题×季度，格内完成/条目数">`;
  AX.forEach((q,i)=>{ s+=`<text x="${LW+i*CW+CW/2}" y="14" text-anchor="middle" class="rm-th">${esc(q)}</text>`; });
  M.forEach((row,r)=>{
    const y=TOP+r*RH;
    s+=`<text x="${LW-8}" y="${y+CH/2+3.5}" text-anchor="end">${esc(row.theme)}</text>`;
    let sum=0;
    (row.cells||[]).forEach((c,i)=>{
      if(c && Q[i]){
        sum+=c.total;
        const b=bucket(c.total);
        s+=`<g class="rm-s${b}"><rect class="rm-cell" x="${cellX(i)}" y="${y+2}" width="${cellW}" height="${CH-4}" rx="4"/>`
         + `<text x="${LW+i*CW+CW/2}" y="${y+CH/2+3.5}" text-anchor="middle">${c.done}/${c.total}</text>`
         + `<title>${esc(row.theme)} · ${esc(AX[i]||'')}：共 ${c.total} 项（完成 ${c.done}、进行 ${c.planned||0}`
         + (c.dropped?`、砍掉 ${c.dropped}`:'') + `）</title></g>`;
      } else if(!Q[i]){ /* 未发布季度的空格子在整列块里画 */ }
      else s+=`<g class="rm-none"><rect x="${cellX(i)}" y="${y+2}" width="${cellW}" height="${CH-4}" rx="4"/>`
           + `<text x="${LW+i*CW+CW/2}" y="${y+CH/2+3.5}" text-anchor="middle">—</text></g>`;
    });
    s+=`<text class="rm-sum" x="${LW+AX.length*CW+8}" y="${y+CH/2+3.5}">Σ${sum}</text>`;
  });
  // 未发布季度：整列虚线框 + 居中说明
  Q.forEach((qq,i)=>{ if(!qq){
    const x=LW+i*CW+2, h=M.length*RH-4;
    s+=`<g class="rm-pend"><rect x="${x}" y="${TOP+2}" width="${cellW}" height="${h}" rx="4"/>`
     + `<text x="${LW+i*CW+CW/2}" y="${TOP+h/2}" text-anchor="middle" transform="rotate(-90 ${LW+i*CW+CW/2} ${TOP+h/2})">未发布 · 待更新</text></g>`;
  }});
  // 季度合计行：完成/总数 + 完成率条
  const by=TOP+M.length*RH+14;
  s+=`<text class="rm-sub" x="${LW-8}" y="${by+9}" text-anchor="end">季度合计</text>`;
  Q.forEach((qq,i)=>{
    const cx=LW+i*CW+CW/2;
    if(qq){
      const pct=Math.round(qq.done/qq.total*100);
      s+=`<rect class="rm-track" x="${LW+i*CW+7}" y="${by}" width="${CW-14}" height="5" rx="2.5"/>`
       + `<rect class="rm-bar" x="${LW+i*CW+7}" y="${by}" width="${(CW-14)*qq.done/qq.total}" height="5" rx="2.5"/>`
       + `<text class="rm-sub" x="${cx}" y="${by+18}" text-anchor="middle">${qq.done}/${qq.total} 条 · ${pct}%</text>`;
    } else s+=`<text class="rm-sub" x="${cx}" y="${by+9}" text-anchor="middle">?</text>`;
  });
  s+='</svg>';
  const sw=[1,2,3,4,5].map(b=>`<i class="rm-s${b}" style="background:var(--rm${b})"></i>`).join('');
  return `<div class="rm-wrap">${s}</div><div class="rm-legend">格内 = 完成/条目数 ${sw} 色深 = 条目数 0→12+${st.note?` · ${esc(st.note)}`:''}</div>`;
}

const link = it => it.url ? `<a href="${esc(it.url)}" target="_blank">${esc(it.title)}</a>` : esc(it.title);
const ev = blk => blk && blk.evidence ? `<div class="fa-ev">出处：${esc(blk.evidence)}</div>` : '';
const list = (blk, render) => {
  if(!blk || !blk.items || !blk.items.length) return '<div class="fa-empty">'+q('?')+'（未整理）</div>';
  return '<ul>' + blk.items.map(it=>`<li>${render(it)}</li>`).join('') + '</ul>';
};

for(const fw of D.frameworks){
  const card = document.createElement('div'); card.className = 'fa-card';
  const rel = fw.releases && fw.releases.items ? fw.releases.items.slice() : [];
  // release 间隔（天）：items 按日期升序计算，展示仍按数据原顺序
  const gapOf = {};
  const asc = rel.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  for(let i=1;i<asc.length;i++){
    const d = (Date.parse(asc[i].date) - Date.parse(asc[i-1].date))/864e5;
    if(!isNaN(d)) gapOf[asc[i].version] = Math.round(d);
  }
  card.innerHTML =
    `<div class="fa-head"><h3><a href="${esc(fw.url||('https://github.com/'+fw.repo))}" target="_blank">${esc(fw.short||fw.repo)}</a></h3>`
    + `<span class="fa-repo">${esc(fw.repo)}</span>`
    + (fw.releases&&fw.releases.cadence?`<span class="fa-chip">发布节奏 ${esc(fw.releases.cadence)}</span>`:'')
    + `</div>`
    + '<div class="fa-secs">'
    + `<div class="fa-sec"><h4>① Roadmap</h4>`
      + roadmapChart(fw.roadmap && fw.roadmap.stats)
      + list(fw.roadmap, it => `<span class="fa-date">${esc(it.time||'?')}</span> · ${link(it)}`
        + ` <span class="fa-chip">${esc(it.status||'?')}</span>`) + ev(fw.roadmap) + '</div>'
    + `<div class="fa-sec"><h4>② RFC 讨论</h4>`
      + list(fw.rfc, it => `${esc(it.id||'')} ${link(it)} <span class="fa-date">${esc(it.date||'?')}</span>`
        + ` <span class="fa-chip">${esc(it.state||'?')}</span>` + (it.summary?`<br>${esc(it.summary)}`:'')) + ev(fw.rfc) + '</div>'
    + `<div class="fa-sec"><h4>③ Release 时间</h4>`
      + (rel.length ? '<table><tr><th>版本</th><th>日期</th><th>距上一版</th></tr>'
        + rel.map(it=>`<tr><td><a href="${esc(it.url||'#')}" target="_blank">${esc(it.version)}</a></td>`
          + `<td class="num">${esc(it.date||'?')}</td>`
          + `<td class="num">${gapOf[it.version]!=null?gapOf[it.version]+' 天':'?'}</td></tr>`).join('')
        + '</table>' : '<div class="fa-empty">'+q('?')+'（未抓取）</div>') + ev(fw.releases) + '</div>'
    + `<div class="fa-sec"><h4>④ Release feature 分析</h4>`
      + list(fw.features, it => `<b>${esc(it.version)}</b> <span class="fa-date">${esc(it.date||'?')}</span>`
        + '<br>' + (it.highlights||[]).map(h=>'· '+esc(h)).join('<br>')) + ev(fw.features) + '</div>'
    + `<div class="fa-sec"><h4>⑤ 热门技术讨论</h4>`
      + list(fw.hot, it => `<span class="fa-chip">${esc(it.kind||'?')}</span> ${link(it)}`
        + ` <span class="fa-date">${esc(it.date||'?')}</span>`
        + (it.heat?` · ${esc(it.heat)}`:'') + (it.topic?` · <i>${esc(it.topic)}</i>`:'')) + ev(fw.hot) + '</div>'
    + '</div>';
  box.appendChild(card);
}
if(onStep) onStep('已更新 ✓',1);
};
window.__initAna();
