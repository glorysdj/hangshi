// common.js — 各页共用探针。hangshiAvail：优先量实际容器 clientWidth；
// 单模块页上其它 chartwrap 不存在 → null 容错（拆分自 charts.html 内联版，2026-12-27）。
function hangshiAvail(){
  for(const id of ['chartwrap2','chartwrap','chartwrap3','chartwrap4']){
    const e = document.getElementById(id);
    const w = e ? e.clientWidth : 0;
    if(w > 200) return w - 16;
  }
  const fw = document.querySelector('.framewrap');
  if(fw && fw.clientWidth > 200) return fw.clientWidth - 16;
  const vw = document.documentElement.clientWidth;
  const p = Math.min(40, Math.max(12, vw*0.03));   // .viz-root 横向 padding clamp(12px,3vw,40px)
  return vw - 2*p - 18;                            // 18 = wrap 边框 2 + padding 16
}
