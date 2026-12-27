// forward.js — 由 tooling 拆分自旧单页 web/charts.html（glorysdj 2026-12-27 分页面改版）。
// 模型图模块：解剖数据内嵌本页（原 s2，已去 tab 切换层）。
/* ================= Tab 2 · 模型图（架构图 + forward 解剖）=================
   方法沿用 InfoQ《如何定量分析 Llama 3》：matmul FLOPs = 2·M·K·N，shape 记 [B,S,H]。
   新模型走四层证据链：config → forward 源码 → ckpt 张量名单+safetensors header 抽样（不下载权重）→ 跨框架比对；
   参数量与 ckpt total_size 字节级对账（先例 tooling/derive_qwen4.py，diff 0）；
   结论标 已证实/推断/未知，区分 模型架构 ≠ 推理执行图 ≠ 硬件执行。证据链见各模型 source_evidence.md。
   代码锚点（抓取自各仓库 main 分支，行号按此 commit 核对）：
     Llama-3.1-8B  T transformers @bdc94eee (2026-11-25) models/llama/modeling_llama.py
                   V vLLM         @b936e142 (2026-11-09) model_executor/models/llama.py
                   S SGLang       @486ba57c (2026-12-03) sglang/srt/models/llama.py
     DeepSeek-V4-Pro T transformers @ed2cd1f4 (2026-12-08) models/deepseek_v4/modeling_deepseek_v4.py（+configuration :28-32/144/262-275）
                   V vLLM         @75b6ad67 (2026-12-08) vllm/models/deepseek_v4/（nvidia/model·mtp·dspark + attention/compressor/sparse_mla + ops/*_cutedsl）
                   S SGLang       @3d4f0658 (2026-12-08) sglang/srt/models/deepseek_v4.py（+layers/attention/dsv4/{compressor,indexer}·deepseek_v4_mhc.py）
                   解剖已上线：61 层全带 KV 压缩器（CSA×30 4:1+Indexer Top-1024 / HCA×31 128:1）· mHC 4 流 Sinkhorn×20 · 384选6+1（前3层 hash 查表）· MTP×1
                   证据链：deepseek-v4-pro/source_evidence.md · tooling/derive_deepseek_v4_pro.py（145,116 张量 / 98 类，字节 diff 0）
     DeepSeek-V4.1-Flash T transformers —— 未支持（main 无 deepseek_v41 目录，2026-12-10 复查）
                   V vLLM         @75b6ad67 (2026-12-08) vllm/models/deepseek_v41/（attention.py:417-462 源层复用 · compressor.py:303-348 · nvidia/model·dspark · common/engram · sparse_mla）
                   S SGLang       @3d4f0658 (2026-12-08) sglang/srt/models/deepseek_v4.py（V4.1 类同居此文件 · :3427/4073/4108 Engram）+ srt/layers/engram.py @be2cd8ae (2026-12-10) :2018-2027
                   解剖已上线：40 层，只有 4 个 KV 源层带压缩器（ratio 2×18 / 1×20）+ 8 个 Index 源层，其余复用 max(s≤i) · Engram n-gram 表只在第 1/14 层（196.6B 参数，gather）· mHC 无 hc_head · 384选6+1（无 hash-MoE，带 bias_vl）· MTP×3 = DSpark 草稿
                   证据链：deepseek-v4-1-flash/source_evidence.md · tooling/derive_deepseek_v41_flash.py（96,085 张量 / 120 类，字节 diff 0；官方 552B = 主干不含 Engram 表）
     DeepSeek V3   T transformers @08641c5b (2026-12-04) models/deepseek_v3/modeling_deepseek_v3.py
                   V vLLM         @f3698f2c (2026-12-05) model_executor/models/deepseek_v2.py（V3 与 V2 同文件）
                   S SGLang       @4d2b0aea (2026-12-05) sglang/srt/models/deepseek_v2.py
     Qwen3.6       T transformers @fbdb715c (2026-12-05) models/qwen3_5[/qwen3_5_moe]/modeling_qwen3_5[_moe].py
                   V vLLM         @fd197652 (2026-12-06) models/qwen3_5.py（层复用 qwen3_next.py · GDN 在 layers/mamba/gdn/）
                   S SGLang       @291fbfcc (2026-12-05) sglang/srt/models/qwen3_5.py
     Qwen4-35B-A3B T transformers @cff9901b (2026-12-04) models/qwen4_moe/modeling_qwen4_moe.py
                   V vLLM         @f7a4f898 (2026-12-06) vllm/models/qwen4_exp/（nvidia/amd/xpu model+mtp · common hc/qsa_indexer/ngram；命名 Qwen4Exp，2026-08-26 #48337 首发——12-06 晨检曾误报未支持）
                   S SGLang       @37c6b4cf (2026-12-03) sglang/srt/models/qwen4_exp.py（+ _mtp/_ple_table）
                   解剖已上线：QSA 组打分→Top-512 组→稀疏 attention（≤2048 KV）· 4 流 Hyper-Connections · PLE（第 2 层）
                   证据链：qwen4-35b-a3b/source_evidence.md · tooling/derive_qwen4.py（字节 diff 0） */
(()=>{
const st={mode:'prefill',B:1,S:4096,SP:4096};
const p =n=>n>=1e9?(n/1e9).toFixed(2)+'B':n>=1e6?(n/1e6).toFixed(1)+'M':String(n);
const pf=x=>x>=1e12?(x/1e12).toFixed(2)+' TFLOP':x>=1e9?(x/1e9).toFixed(2)+' GFLOP'
            :x>=1e6?(x/1e6).toFixed(1)+' MFLOP':Math.round(x)+' FLOP';
const pb=x=>x>=1e9?(x/1e9).toFixed(2)+' GB':x>=1e6?(x/1e6).toFixed(1)+' MB'
            :x>=1e3?(x/1e3).toFixed(1)+' KB':x+' B';
const tip=document.getElementById('tip');
const showTip=(html,ev)=>{tip.innerHTML=html;tip.style.display='block';moveTip(ev);};
const moveTip=ev=>{tip.style.left=Math.min(ev.clientX+14,innerWidth-320)+'px';
  tip.style.top=Math.min(ev.clientY+14,innerHeight-260)+'px';};
const KIND={
  io:{c:'#8a6d3b',t:'输入/输出'}, lookup:{c:'#3f9d5c',t:'查表'},
  rope:{c:'#2fa39a',t:'RoPE'}, norm:{c:'#9a9a9a',t:'RMSNorm'},
  proj:{c:'#3f7fc1',t:'线性投影 (GEMM)'}, attn:{c:'#6f5fc4',t:'注意力/KV'},
  elem:{c:'#c9a227',t:'逐元素'}, head:{c:'#f47230',t:'输出头'},
  moe:{c:'#c2579b',t:'MoE 路由/专家'}};

function llamaModel(){
 const C={H:4096,L:32,NH:32,NKV:8,HD:128,I:14336,V:128256,DT:2,CTX:131072};
 const WQ=C.H*C.H, WK=C.H*C.H*C.NKV/C.NH, WF=C.H*C.I;
 const PL=WQ*2+WK*2+WF*3, LIN=C.L*PL+C.V*C.H, TOT=C.L*(PL+2*C.H)+2*C.V*C.H+C.H;
 return {
  name:'Llama-3.1-8B', C, LIN, TOT, wBytes:TOT*C.DT, wLabel:'读权重（每步，batch 共享）',
  kvTokTot:C.L*2*C.NKV*C.HD*C.DT,
  attFlops:(B,Q,sq)=>C.L*4*B*Q*sq*C.H,
  attLabel:'注意力（因果平均 S̄=S/2）',
  arch:{img:'arch/llama-3-1-8b.webp',
   note:'图源 Sebastian Raschka — LLM Architecture Gallery「Llama 3 8B」条目；3.1 与其架构相同，仅扩 ctx + RoPE 缩放。<a href="https://sebastianraschka.com/llm-architecture-gallery/models/llama-3-8b/" target="_blank" rel="noopener">原条目</a>',
   pipe:{img:'arch/llama3-1-8b-pipeline.png',note:'自绘前向管线图 · dense 基线：GQA（32Q/8KV · HD128）+ SwiGLU FFN ×32 层 · 每盒装计算式/矩阵流（[B,S,·]⊗Wᵀ[乘序]）/weight/flops · 数字由官方 config 推导（InfoQ 方法）'}},
  REF:{T:{f:'transformers:src/transformers/models/llama/modeling_llama.py',sha:'bdc94eee 2026-11-25'},
       V:{f:'vllm:vllm/model_executor/models/llama.py',sha:'b936e142 2026-11-09'},
       S:{f:'sglang:python/sglang/srt/models/llama.py',sha:'486ba57c 2026-12-03'}},
  chips:['H=4096','layers=32','heads=32','KV heads=8（GQA 4:1）','head_dim=128','inter=14336（=3.5H）',
   'vocab=128256','untied：embed≠lm_head','bf16','ctx=131072','θ=5e5 + llama3 ×8'],
  flownote:'注：RoPE/RMSNorm/SwiGLU/残差这类逐元素项合计 <0.1% FLOPs，只计带宽不计入总量；预填充注意力按因果掩码平均 S̄=S/2；GQA 不改变 FLOPs，只把 KV 缓存缩到 1/4。',
  bands:[
   {cls:'p',n:4,h:`输入 norm + QKV 投影（GEMM · q∥k∥v 三线并行）· q=${p(WQ)} · k=v=${p(WK)}`},
   {cls:'a',n:3,h:'Attention 核心（RoPE · KV cache · QKᵀ→softmax→×V）'},
   {cls:'o',n:2,h:`输出投影 o_proj ${p(WQ)} + residual`},
   {cls:'f',n:6,h:`FFN 子层 · SwiGLU（gate∥up）· 每层 3×H×14336 = ${p(3*WF)}`}],
  head:st=>`Transformer 层 × ${C.L} · 每层 matmul 参数 ${p(PL)} · `+
    (st.mode==='prefill'?`S=${st.S}（因果平均 S̄=${st.S/2}）`:`查询长度 1，S′=${st.SP}`),
  rows(st){
  const pre=st.mode==='prefill', Q=pre?'S':'1', Sq=pre?st.S:1, Sbar=pre?st.S/2:st.SP;
  const B=st.B, b=q=>`[${B},${q},${C.H}]`;
  const R=(g,kind,nm,calc,shp,fl,rf,note,par)=>({g,kind,nm,calc,shp,fl,rf,note,par});
  return [
    R('pre','io','input_ids','',
      `int64 [B,${Q}]`,
      'tokenize 之后',null,'每行一条序列，取值 0..128255（config.vocab_size）；无 matmul'),
    R('pre','lookup','Embedding 查表','eₜ = E[t]（按 token id 取第 t 行）',
      `[B,${Q}] →gather(E)→ e ${b(Q)}`,
      `weight = ${C.V}×${C.H} = ${p(C.V*C.H)}`,
      {T:'372 embed_tokens(input_ids)',V:'382/404 VocabParallelEmbedding',S:'445 VocabParallelEmbedding'},'vLLM/SGLang 按 TP rank 切分词表（VocabParallelEmbedding）；gather 查表，无 GEMM/matmul'),
    R('pre','rope','RoPE cos/sin 预计算','θᵢ = 500000^(−2i/128) · cos/sin = trig(pos·θᵢ)',
      `[B,${Q},${C.HD}] ×2（cos,sin）`,
      'θ=5e5 + llama3 插值(×8) \nflops = 可忽略，循环外一次算好',
      {T:'110 LlamaRotaryEmbedding.forward',V:'243 get_rope(…)',S:'233 get_rope(…)'},
      '32 层共享同一组 cos/sin'),
    R('L','norm','input RMSNorm','y = x·γ / √(mean(x²)+ε)',`${b(Q)} → 同 shape`,
      `γ 参数 ${C.H} 个`,
      {T:'297 调用（62-67 impl：升 fp32 再算）',V:'324 与上一步 residual 融合成一个 kernel',S:'413 attn_boundary.prepare'},'Llama 全部用 RMSNorm，没有 LayerNorm 的均值项；逐元素（含均方根除法），无 matmul'),
    R('L','proj','q_proj','q = x·W_qᵀ',`x [B,${Q},${C.H}]⊗W_qᵀ[${C.H},${C.NH*C.HD}]→ q [B,${Q},${C.NH*C.HD}]`,
      `weight = ${C.H}×${C.NH*C.HD} = ${p(WQ)} \nflops = 2·S·${C.H}·${C.NH*C.HD} = ${pf(2*B*Sq*C.H*C.H)}`,
      {T:'244 q_proj(…).view(B,Q,32,128).transpose(1,2)',V:'229 与 K/V 融合成一次 GEMM',S:'252 同 vLLM'},
      '32 头 ×128；transformers 得 [B,32,S,128]','qkv'),
    R('L','proj','k_proj','k = x·W_kᵀ',`x [B,${Q},${C.H}]⊗W_kᵀ[${C.H},${C.NKV*C.HD}]→ k [B,${Q},${C.NKV*C.HD}]`,
      `weight = ${C.H}×${C.NKV*C.HD} = ${p(WK)} \nflops = 2·S·${C.H}·${C.NKV*C.HD} = ${pf(2*B*Sq*C.H*C.NKV*C.HD)}`,
      {T:'245 k_proj(…)',V:'229/230 qkv GEMM 后 split',S:'251'},
      'GQA：K 只有 8 头，矩阵宽 1024 而不是 4096','qkv'),
    R('L','proj','v_proj','v = x·W_vᵀ',`x [B,${Q},${C.H}]⊗W_vᵀ[${C.H},${C.NKV*C.HD}]→ v [B,${Q},${C.NKV*C.HD}]`,
      `weight = ${C.H}×${C.NKV*C.HD} = ${p(WK)} \nflops = 2·S·${C.H}·${C.NKV*C.HD} = ${pf(2*B*Sq*C.H*C.NKV*C.HD)}`,
      {T:'246 v_proj(…)',V:'229/230 split [4096,1024,1024]',S:'253'},
      'V 同样 8 头；K/V 各缓存 1024 维/token','qkv'),
    R('L','rope','q,k 施加 RoPE','q′ = q·cos + rot(q)·sin · rot=[−x₂,x₁,−x₄,x₃,…]',
      `[B,${C.NH},${Q},${C.HD}] / [B,${C.NKV},${Q},${C.HD}]`,
      'f = 可忽略',
      {T:'249 apply_rotary_pos_emb(127-149)',V:'231 rotary_emb(positions,q,k)',S:'254'},'每对分量按位置角 pos·θᵢ 旋转：相对位置只进 QKᵀ；逐元素旋转；带宽操作'),
    R('L','attn','KV cache 追加','cache[s] ← k, v（只复制，无算术）',
      `新 K,V [B,${C.NKV},${Q},${C.HD}] → 缓存 [B,${C.NKV},S′,${C.HD}]`,
      pre?'预填充：整段写入缓存':'decode：每步只追加 1 行',
      {T:'252 cache.update(…)',V:'212 Attention(…paged cache…)',S:'241 RadixAttention(radix 前缀树)'},
      'vLLM paged block / SGLang radix tree 前缀复用，容量数字见右侧 KV 卡'),
    R('L','attn','Attention：QKᵀ → softmax → ×V','A = softmax(QKᵀ/√128 + causal_mask) · O = A·V',
      `Q [B,${C.NH},${Q},${C.HD}]⊗K [B,${C.NKV},S′,${C.HD}]ᵀ→ scores [B,${C.NH},${Q},S′] →softmax→ A⊗V [S′,${C.HD}]→ O →concat [B,${Q},${C.NH*C.HD}]`,
      `flops = 4·B·${Q}·S̄·${C.NH*C.HD} = ${pf(4*B*Sq*Sbar*C.H)}（S̄：因果预填充取 S/2，decode 取 S′）`,
      {T:'258 attention_interface(sdpa/flash/eager)',V:'232 self.attn(q,k,v) FlashAttention 后端',S:'295 self.attn(q,k,v,forward_batch)'},
      'GQA：4 个 Q 头共享 1 个 KV 头，只是广播读取，不增加 matmul FLOPs；softmax 本身可忽略；GQA 共享'),
    R('L','proj','o_proj','o = a·W_oᵀ',`a [B,${Q},${C.NH*C.HD}]⊗W_oᵀ[${C.NH*C.HD},${C.H}]→ y ${b(Q)}`,
      `weight = ${C.NH*C.HD}×${C.H} = ${p(WQ)} \nflops = 2·S·${C.H}·${C.NH*C.HD} = ${pf(2*B*Sq*C.H*C.H)}`,
      {T:'269-270 reshape 回 [B,S,4096] 再 o_proj',V:'233 RowParallelLinear',S:'296'},
      'TP 切分时 o_proj 是 RowParallel：各 rank 部分和后 all-reduce'),
    R('L','elem','residual add','x₂ = x + o',`${b(Q)} + ${b(Q)} → ${b(Q)}`,
      `逐元素 ${B*Sq*C.H} 次加法`,
      {T:'308 residual + hidden_states',V:'324 已融进下一个 RMSNorm',S:'423 attn_boundary.finish'},'逐元素加法'),
    R('L','norm','post-attention RMSNorm','y = x₂·γ / √(mean(x₂²)+ε)',`${b(Q)} → 同 shape`,`γ ${C.H}`,
      {T:'312',V:'328 fused add+RMSNorm',S:'424 ffn_boundary.prepare'},'逐元素，无 matmul'),
    R('L','proj','gate_proj','g = x₂·W_gateᵀ',`x₂ [B,${Q},${C.H}]⊗W_gateᵀ[${C.H},${C.I}]→ g [B,${Q},${C.I}]`,
      `weight = ${C.H}×${C.I} = ${p(WF)} \nflops = 2·S·${C.H}·${C.I} = ${pf(2*B*Sq*C.I*C.H)}`,
      {T:'158-163 nn.Linear(gate)',V:'119 融合 gate_up_proj → [B·S, 28672]',S:'138 融合（dual-gemm 136）'},
      'SwiGLU 中间维 14336 = 3.5H','gu'),
    R('L','proj','up_proj','u = x₂·W_upᵀ',`x₂ [B,${Q},${C.H}]∥⊗W_upᵀ[${C.H},${C.I}]→ u [B,${Q},${C.I}]`,
      `weight = ${C.H}×${C.I} = ${p(WF)} \nflops = 2·S·${C.H}·${C.I} = ${pf(2*B*Sq*C.I*C.H)}`,
      {T:'160 nn.Linear(up)',V:'119 同上（一个 kernel）',S:'138 同上'},
      '与 gate 同一输入并行，下一步才相乘','gu'),
    R('L','elem','SiLU(gate) × up','h = SiLU(g) ⊙ u · SiLU(z) = z·σ(z)',`[B,${Q},${C.I}] ×2 → [B,${Q},${C.I}]`,
      `逐元素 ${B*Sq*C.I} 次`,
      {T:'164 act_fn=SiLU',V:'116/120 SiluAndMul 一个 kernel',S:'146 (+fp4 融合 140)'},'逐元素，无 matmul'),
    R('L','proj','down_proj','m = h·W_downᵀ',`h [B,${Q},${C.I}]⊗W_downᵀ[${C.I},${C.H}]→ m ${b(Q)}`,
      `weight = ${C.I}×${C.H} = ${p(WF)} \nflops = 2·S·${C.I}·${C.H} = ${pf(2*B*Sq*C.I*C.H)}`,
      {T:'164 down_proj(…)',V:'121 RowParallelLinear',S:'143'},null),
    R('L','elem','residual add','x₃ = x₂ + m',`${b(Q)} + ${b(Q)} → ${b(Q)}`,
      '逐元素',{T:'314',V:'329',S:'426 ffn_boundary.finish'},'逐元素加法'),
    R('post','norm','final RMSNorm','y = x₃·γ / √(mean(x₃²)+ε)',`${b(Q)} → 同 shape`,`γ ${C.H}`,
      {T:'404 self.norm(hidden_states)',V:'450 fused add+RMSNorm',S:'512'},'逐元素，无 matmul'),
    R('post','head','lm_head','logits = x₃·W_lmᵀ',`x₃ [B,${Q},${C.H}]⊗W_lmᵀ[${C.H},${C.V}]→ logits [B,${Q},${C.V}]`,
      `weight = ${C.H}×${C.V} = ${p(C.H*C.V)} \nflops = 2·S·${C.H}·${C.V} = ${pf(2*B*Sq*C.H*C.V)}`,
      {T:'471 logits = lm_head(hidden_states)',V:'547 logits_processor(lm_head, …)',S:'638 logits_processor(lm_head, …)'},
      'config untied：lm_head 与 Embedding 不共享权重；推理框架只对新生成的行算 logits'),
    R('post','io','logits → 采样','p = softmax(logits/T) · top-k/top-p 重采样',
      `logits [B,${Q},${C.V}]`,
      'softmax/top-p/top-k',null,'transformers: GenerationMixin；vLLM/SGLang: sampler 在调度层；matmul 之外'),
  ];},
  paramTable(){return `
<tr><td>Embedding V×H</td><td class="num">${p(C.V*C.H)}</td></tr>
<tr><td>每层 Q,O proj（2×H²）</td><td class="num">${p(2*WQ)}</td></tr>
<tr><td>每层 K,V proj（2×H×1024）</td><td class="num">${p(2*WK)}</td></tr>
<tr><td>每层 gate,up,down（3×H×14336）</td><td class="num">${p(3*WF)}</td></tr>
<tr><td>× 32 层小计（含 norm γ）</td><td class="num">${p(C.L*(PL+2*C.H))}</td></tr>
<tr><td>lm_head H×V</td><td class="num">${p(C.V*C.H)}</td></tr>
<tr><td><b>总参数</b></td><td class="num"><b>${(TOT/1e9).toFixed(3)}B</b></td></tr>
<tr><td>权重显存（bf16）</td><td class="num">${pb(TOT*C.DT)}</td></tr>`;},
  kvTable(st){return `
<tr><td>每层每 token 2·KV头·d·bf16</td><td class="num">${pb(2*C.NKV*C.HD*C.DT)}</td></tr>
<tr><td>全模型 32 层</td><td class="num">${pb(this.kvTokTot)}/token</td></tr>
<tr><td>S′=${st.SP} 时</td><td class="num">${pb(st.SP*this.kvTokTot)}</td></tr>
<tr><td>拉满 ctx=${C.CTX}</td><td class="num">${pb(C.CTX*this.kvTokTot)}/条序列</td></tr>
<tr><td>对照：无 GQA（32 KV 头）会是</td><td class="num">${pb(C.CTX*C.L*2*C.NH*C.HD*C.DT)}（×4）</td></tr>`;}
 };
}

function dsModel(){
 const C={H:7168,L:61,NH:128,NHD:192,VHD:128,QLO:1536,KVLO:512,PE:64,DI:18432,EI:2048,
          E:256,AK:9,DFN:3,V:129280,DT:2,CTX:163840};
 const WQA=C.H*C.QLO, WQB=C.QLO*C.NH*C.NHD, WKA=C.H*(C.KVLO+C.PE),
       WKB=C.KVLO*C.NH*(C.NHD-C.PE+C.VHD), WO=C.NH*C.VHD*C.H;
 const ATT=WQA+WQB+WKA+WKB+WO, WR=C.H*C.E, EXP3=3*C.H*C.EI, DFF=3*C.H*C.DI;
 const MOEL=(C.L-C.DFN);
 const LIN=C.L*ATT+C.DFN*DFF+MOEL*(C.AK*EXP3+WR)+C.H*C.V;
 const TOT=2*C.H*C.V+C.L*ATT+C.DFN*DFF+MOEL*((C.E+1)*EXP3+WR);
 return {
  name:'DeepSeek V3（671B-A37B）', C, LIN, TOT, wBytes:LIN*C.DT, wLabel:'读权重（只读激活专家）',
  kvTokTot:C.L*(C.KVLO+C.PE)*C.DT,
  attFlops:(B,Q,sq)=>C.L*2*B*Q*sq*(C.NH*C.NHD+C.NH*C.VHD),
  arch:{img:null,
   note:'Raschka 图库暂未收录 V3 架构图（只有 V4）；结构图见 <a href="https://arxiv.org/abs/2412.19437" target="_blank" rel="noopener">DeepSeek-V3 技术报告</a>。本页 pipeline 与右侧卡片按官方 config 完整展开。',
   pipe:{img:'arch/deepseek-v3-pipeline.png',note:'自绘前向管线图 · MLA（latent 576 · 吸收式）+ MoE 256选8+1（前3层 dense）×61 层 · 每盒装计算式/矩阵流（[B,S,·]⊗Wᵀ[乘序]）/weight/flops · 数字由官方 config 推导'}},
  REF:{T:{f:'transformers:src/transformers/models/deepseek_v3/modeling_deepseek_v3.py',sha:'08641c5b 2026-12-04'},
       V:{f:'vllm:vllm/model_executor/models/deepseek_v2.py（V3 与 V2 同文件）',sha:'f3698f2c 2026-12-05'},
       S:{f:'sglang:python/sglang/srt/models/deepseek_v2.py',sha:'4d2b0aea 2026-12-05'}},
  chips:['H=7168','layers=61','前 3 层 dense FFN','heads=128','q_lora=1536','kv_lora=512+64',
   'nope 128 + rope 64','experts=256（8+1 激活）','moe_inter=2048','dense inter=18432',
   'vocab=129280','untied','官方权重 fp8 · 解剖按 bf16','ctx=163840（YaRN×40）','θ=1e4 仅 64 维 RoPE'],
  flownote:'注：MLA 的 decode 在 vLLM/SGLang 走吸收式——W_uk/W_uv 折进 q 与 o_proj，缓存只存 576 维 latent；MoE FLOPs 按激活 8+1/256 计；前 3 层为 dense FFN；路由/RMSNorm/残差 FLOPs 可忽略。',
  bands:[
   {cls:'p',n:4,h:`输入 norm + MLA 压缩投影（q_a∥kv_a）· q_a ${p(WQA)} · kv_a ${p(WKA)} · q_b ${p(WQB)}`},
   {cls:'a',n:4,h:`Attention 核心（partial RoPE 64 · latent cache 576 · kv_b ${p(WKB)} 展开 · QKᵀ→×V）`},
   {cls:'o',n:2,h:`输出投影 o_proj ${p(WO)} + residual（吸收式 W_uv 折进这里）`},
   {cls:'f',n:7,h:`FFN/MoE 子层 · 前 3 层 dense（3×H×18432）· 后 58 层 256 选 8+1（gate∥up）· 每 MoE 层激活 ${p(C.AK*EXP3+WR)}`}],
  head:st=>`Transformer 层 × ${C.L} · 前 ${C.DFN} 层 dense FFN、后 ${MOEL} 层 MoE（256 选 ${C.AK-1}+1） · `+
    `每层 attention matmul ${p(ATT)} · `+
    (st.mode==='prefill'?`S=${st.S}（因果平均 S̄=${st.S/2}）`:`查询长度 1，S′=${st.SP}`),
  rows(st){
  const pre=st.mode==='prefill', Q=pre?'S':'1', Sq=pre?st.S:1, Sbar=pre?st.S/2:st.SP;
  const B=st.B, b=q=>`[${B},${q},${C.H}]`;
  const R=(g,kind,nm,calc,shp,fl,rf,note,par)=>({g,kind,nm,calc,shp,fl,rf,note,par});
  return [
    R('pre','io','input_ids','',
      `int64 [B,${Q}]`,
      'tokenize 之后',null,'每行一条序列，取值 0..129279（config.vocab_size）；无 matmul'),
    R('pre','lookup','Embedding 查表','eₜ = E[t]（按 token id 取第 t 行）',
      `[B,${Q}] →gather(E)→ e ${b(Q)}`,
      `weight = ${C.V}×${C.H} = ${p(C.V*C.H)}`,
      {T:'586 embed_tokens(input_ids)',V:'1403 VocabParallelEmbedding',S:'3159 VocabParallelEmbedding'},'config untied：lm_head 与 Embedding 不共享；官方权重 fp8 块量化，解剖按 bf16 口径；gather 查表，无 GEMM/matmul'),
    R('pre','rope','RoPE cos/sin 预计算','θᵢ = 10000^(−2i/64) · YaRN factor=40',
      `[B,${Q},64] ×2（cos,sin）`,
      '4096→163840 \nflops = 可忽略，循环外一次算好',
      {T:'69 yarn 初始化 / 604 rotary_emb(…)',V:'555 deepseek_yarn 参数构造块',S:'2305 get_rope_wrapper(…)'},
      '只给 64 维 rope 部分生成旋转角；nope 128 维不带位置信息'),
    R('L','norm','input RMSNorm','y = x·γ / √(mean(x²)+ε)',`${b(Q)} → 同 shape`,
      `γ 参数 ${C.H} 个`,
      {T:'497 self.input_layernorm(hidden_states)',V:'1540 fused add+RMSNorm（层边界）',S:'2996 attn_boundary.prepare'},'eps=1e-6（rms_norm_eps）；逐元素，无 matmul'),
    R('L','proj','q_a_proj + RMSNorm','q̂ = x·W_qaᵀ → RMSNorm(q̂)',`x [B,${Q},7168]⊗W_qaᵀ[7168,1536]→ q̂ [B,${Q},1536] →RMSNorm→`,
      `weight = 7168×1536 = ${p(WQA)} \nflops = 2·S·7168·1536 = ${pf(2*B*Sq*WQA)}`,
      {T:'425 q_b_proj(q_a_layernorm(q_a_proj(x)))',V:'497 ReplicatedLinear / 602 q_a_layernorm',S:'2698 fused_a_gemm（与 kv_a 融成一次 GEMM）'},
      '先把 7168 压到 1536——省 q_b 的输入宽','mla'),
    R('L','proj','kv_a_proj + RMSNorm','c‖k_pe = x·W_kv_aᵀ → RMSNorm(c)',`x [B,${Q},7168]⊗W_kv_aᵀ[7168,576]→ c‖k_pe [B,${Q},576]（512 latent ‖ 64 k_pe）`,
      `weight = 7168×576 = ${p(WKA)} \nflops = 2·S·7168·576 = ${pf(2*B*Sq*WKA)}`,
      {T:'429-431 kv_a_proj_with_mqa + kv_a_layernorm',V:'521 ReplicatedLinear / 528 RMSNorm',S:'2227 定义 / 与 q_a 融合 2698'},
      '这就是要缓存的东西：576 维 latent','mla'),
    R('L','proj','q_b_proj','q = q̂·W_qbᵀ',`q̂ [B,${Q},1536]⊗W_qbᵀ[1536,24576]→ q [B,${Q},24576]（128 头 ×192）`,
      `weight = 1536×24576 = ${p(WQB)} \nflops = 2·S·1536·24576 = ${pf(2*B*Sq*WQB)}`,
      {T:'425（同一行链）',V:'505 ColumnParallelLinear',S:'2742 q_b_proj'},
      '每头 192 = nope 128 + rope 64'),
    R('L','rope','k_pe,q_pe 施加 RoPE','k_pe′ = k_pe·cos + rot(k_pe)·sin',
      `[B,128,${Q},64] / [B,1,${Q},64]`,
      'f = 可忽略',
      {T:'439-440 apply_rotary_pos_emb(q_rot,k_rot)',V:'618 rotary_emb(positions,q_pe,k_pe)',S:'get_rope 结果在 attn 内施加'},'partial RoPE：192 维里只有 64 维参与位置；只转 64 维；带宽操作'),
    R('L','attn','latent KV cache 追加','cache[s] ← (c, k_pe)（576 维 · 单头）',
      `[B,1,${Q},512] + [B,1,${Q},64] → 缓存 [B,1,S′,576]`,
      pre?'预填充：整段写入缓存':`decode：每步只追加 1 行（576×2B/层）`,
      {T:'444 cache.update(kv_nope,k_rot,…)',V:'610 latent_cache.split([512,64])',S:'2321 attn_mqa = RadixAttention(MLA latent)'},
      '与 GQA 对照：Llama 每层每 token 4096B，这里 1152B；展开缓存对照见右侧 KV 卡'),
    R('L','proj','kv_b_proj（展开）','k,v = c·W_kv_bᵀ（128 头 nope128 + v128）',`c [B,${Q},512]⊗W_kv_bᵀ[512,32768]→ k,v [B,${C.NH},${Q},128] ×2（nope128 共享 ‖ v128）`,
      `weight = 512×32768 = ${p(WKB)} \nflops = 2·S·512·32768 = ${pf(2*B*Sq*WKB)}`,
      {T:'391-400 expand_kv(…)',V:'613 kv_b_proj(…)',S:'2279 kv_b_proj / 2550 attn_mha.kv_b_proj'},
      'transformers 显式展开；vLLM/SGLang 的 decode 走吸收式：W_uk/W_uv 折进 q 与 o_proj，不展开'),
    R('L','attn','Attention：QKᵀ → softmax → ×V','A = softmax(QKᵀ/√192 · mscale + causal_mask) · O = A·V',
      `Q [B,${C.NH},${Q},192]⊗K [B,${C.NH},S′,192]ᵀ→ scores [B,${C.NH},${Q},S′] →softmax→ A⊗V [S′,128]→ O [B,${C.NH},${Q},128]`,
      `flops = 2·B·${Q}·S̄·128·(192+128) = ${pf(2*B*Sq*Sbar*(C.NH*C.NHD+C.NH*C.VHD))}（S̄：因果预填充取 S/2，decode 取 S′）`,
      {T:'450-454 attention_interface（eager 236）',V:'633 self.attn(q,k,v) MLA 后端',S:'2321 attn_mqa（吸收式 decode）/ 2364 attn_mha（展开 prefill）'},
      '吸收式下 decode 直接对 576 维 latent 点积：Q̂=q·W_uk，头维从 192 变 576，FLOPs 等价'),
    R('L','proj','o_proj','o = a·W_oᵀ',`a [B,${Q},${C.NH*C.VHD}]⊗W_oᵀ[${C.NH*C.VHD},7168]→ y ${b(Q)}`,
      `weight = 16384×7168 = ${p(WO)} \nflops = 2·S·16384·7168 = ${pf(2*B*Sq*WO)}`,
      {T:'466 attn_output = self.o_proj(…)',V:'637 RowParallelLinear',S:'2288 RowParallelLinear'},
      '吸收式框架里 o_proj 输入再加宽 64 维（W_uv 的 rope 部分折进来）'),
    R('L','elem','residual add','x₂ = x + o',`${b(Q)} + ${b(Q)} → ${b(Q)}`,
      `逐元素 ${B*Sq*C.H} 次加法`,
      {T:'508 residual + hidden_states',V:'1540 已融进下一个 RMSNorm',S:'3028 attn_boundary.finish'},'逐元素加法'),
    R('L','norm','post-attention RMSNorm','y = x₂·γ / √(mean(x₂²)+ε)',`${b(Q)} → 同 shape`,`γ ${C.H}`,
      {T:'512 post_attention_layernorm(…)',V:'层边界 fused add+RMSNorm',S:'3029 ffn_boundary.prepare'},'逐元素，无 matmul'),
    R('L','moe','MoE 路由（sigmoid + noaux_tc）','s = σ(x·W_r) · 组 top-4/8 → 选 top-8 · w×2.5',`x [B,${Q},7168]⊗W_rᵀ[7168,256]→ logits [B,${Q},256] →σ+noaux_tc→ w [B,${Q},8]`,
      `weight = 7168×256 = ${p(WR)}/层 \nflops = 可忽略（不是大 matmul）`,
      {T:'126-157 DeepseekV3TopkRouter.forward',V:'324 GateLinear / 331 e_score_correction_bias',S:'758 MoEGate / 860 TopK'},
      'n_group=8、topk_group=4；无辅助损失，靠 bias 校正负载均衡；小 GEMM'),
    R('L','moe','gate_proj（每激活专家）','g = x₂·W_gᵀ',`x₂⊗W_gᵀ[7168,18432]→ dense(前3层) [B,${Q},18432] ∥ moe(58层) ⊗W_gᵀ[7168,2048]→ ×9（8 路由+1 共享）`,
      `weight = 257×7168×2048 = ${p((C.E+1)*EXP3/3)}/MoE 层（仅 gate） \nflops = 2·S·(3×7168×18432+9×7168×2048) = ${pf(2*B*Sq*(C.DFN*C.H*C.DI+MOEL*C.AK*C.H*C.EI))}`,
      {T:'169 gate_up_proj[expert]',V:'264 dense / 377 FusedMoE',S:'785 fused experts / 2839 dense'},
      '前 3 层 dense FFN（inter=18432）；token 只走 8+1 个专家','gu'),
    R('L','moe','up_proj（每激活专家）','u = x₂·W_uᵀ',`x₂⊗W_gᵀ[7168,18432]→ dense(前3层) [B,${Q},18432] ∥ moe(58层) ⊗W_gᵀ[7168,2048]→ ×9（8 路由+1 共享）`,
      `weight = 与 gate 等大 = ${p((C.E+1)*EXP3/3)}/MoE 层 \nflops = 同 gate`,
      {T:'169 gate_up_proj（gate/up 同一融合权重）',V:'264/377 gate_up 一个 kernel',S:'785 同'},
      '与 gate 同一输入并行；9 路 = 8 路由 + 1 共享专家','gu'),
    R('L','elem','SiLU(gate) × up ×9','h = SiLU(g) ⊙ u · SiLU(z) = z·σ(z)',`[B,${Q},${C.DI}] ×2 → 同形（dense）· [B,${Q},2048] ×2 ×9（moe）· 逐元素无 matmul`,
      `逐元素`,
      {T:'191 SiLU(gate)·up',V:'285 SiluAndMul',S:'融合进 FusedMoE（785）'},null),
    R('L','moe','down ×9 · 路由加权求和','m = Σᵢ wᵢ·(hᵢ·W_dᵀ)',`h_e [B,${Q},2048]×9⊗W_dᵀ[2048,7168]→ Σw→ m [B,${Q},7168]（dense层 18432→7168）`,
      `weight = 257×7168×2048 = ${p((C.E+1)*EXP3/3)}/MoE 层（down 总） \nflops = 2·S·(3×7168×18432+9×7168×2048) = ${pf(2*B*Sq*(C.DFN*C.H*C.DI+MOEL*C.AK*C.H*C.EI))}`,
      {T:'191 down_proj',V:'272 / 377（FusedMoE 内含）',S:'785'},
      '激活 9/257 专家是 A37B 的来源：每 token 只读 9 份 FFN 权重'),
    R('L','elem','residual add','x₃ = x₂ + m',`${b(Q)} + ${b(Q)} → ${b(Q)}`,
      '逐元素',{T:'514 residual + hidden_states',V:'层边界 fused',S:'3048 mlp 调用后 ffn_boundary'},'逐元素加法'),
    R('post','norm','final RMSNorm','y = x₃·γ / √(mean(x₃²)+ε)',`${b(Q)} → 同 shape`,`γ ${C.H}`,
      {T:'617 hidden_states = self.norm(…)',V:'1540 self.norm(hidden,residual)',S:'3224 RMSNorm（模型末端）'},'逐元素，无 matmul'),
    R('post','head','lm_head','logits = x₃·W_lmᵀ',`x₃ [B,${Q},${C.H}]⊗W_lmᵀ[${C.H},${C.V}]→ logits [B,${Q},${C.V}]`,
      `weight = ${C.H}×${C.V} = ${p(C.H*C.V)} \nflops = 2·S·${C.H}·${C.V} = ${pf(2*B*Sq*C.H*C.V)}`,
      {T:'686 logits = lm_head(hidden_states)',V:'1852 ParallelLMHead / 1860 LogitsProcessor',S:'3511 ParallelLMHead / 3521 LogitsProcessor'},
      '官方 MTP 模块（num_nextn_predict_layers=1）训练用，推理解剖不计'),
    R('post','io','logits → 采样','p = softmax(logits/T) · top-k/top-p 重采样',
      `logits [B,${Q},${C.V}]`,
      'softmax/top-p/top-k',null,'transformers: GenerationMixin；vLLM/SGLang: sampler 在调度层；matmul 之外'),
  ];},
  paramTable(){return `
<tr><td>Embedding V×H</td><td class="num">${p(C.V*C.H)}</td></tr>
<tr><td>每层 attention（q_a+q_b+kv_a+kv_b+o）</td><td class="num">${p(ATT)}</td></tr>
<tr><td>× 61 层小计</td><td class="num">${p(C.L*ATT)}</td></tr>
<tr><td>前 3 层 dense FFN（3×H×18432）</td><td class="num">${p(C.DFN*DFF)}</td></tr>
<tr><td>每 MoE 层：256 路由+1 共享+路由网络</td><td class="num">${p((C.E+1)*EXP3+WR)}</td></tr>
<tr><td>× 58 层小计</td><td class="num">${p(MOEL*((C.E+1)*EXP3+WR))}</td></tr>
<tr><td>lm_head H×V</td><td class="num">${p(C.H*C.V)}</td></tr>
<tr><td><b>总参数（与模型卡 671B 一致）</b></td><td class="num"><b>${(TOT/1e9).toFixed(2)}B</b></td></tr>
<tr><td>激活参数（含 embed，对官方 37B）</td><td class="num">${p(LIN+C.H*C.V)}</td></tr>
<tr><td>权重显存（bf16）</td><td class="num">${pb(TOT*C.DT)}</td></tr>`;},
  kvTable(st){const ex=C.L*C.NH*(C.NHD+C.VHD)*C.DT;return `
<tr><td>每层每 token (512+64)·bf16</td><td class="num">${pb((C.KVLO+C.PE)*C.DT)}</td></tr>
<tr><td>全模型 61 层</td><td class="num">${pb(this.kvTokTot)}/token</td></tr>
<tr><td>S′=${st.SP} 时</td><td class="num">${pb(st.SP*this.kvTokTot)}</td></tr>
<tr><td>拉满 ctx=${C.CTX}</td><td class="num">${pb(C.CTX*this.kvTokTot)}/条序列</td></tr>
<tr><td>对照：若展开缓存（128 头 K192+V128）</td><td class="num">${pb(ex)}/token（×${Math.round(ex/this.kvTokTot)}）</td></tr>`;}
 };
}

function dsv4pModel(){
 const C={H:7168,L:61,NH:128,NKV:1,HD:512,QL:1536,OL:1024,OG:16,PE:64,
          E:384,AK:6,SE:1,EI:3072,IHN:64,IHD:128,ITOPK:1024,WIN:128,
          CRC:4,CRH:128,NCSA:30,NHCA:31,NHASH:3,MTP:1,HC:4,SK:20,
          V:129280,DT:2,CTX:1048576};
 const QD=C.NH*C.HD, PDC=2*C.HD, PDH=C.HD;   // CSA 压缩投影 1024（重叠双序列）· HCA 512
 const WQA=C.H*C.QL, WQB=C.QL*QD, WKV=C.H*C.HD, WOA=C.OL*QD, WOB=C.H*C.OG*C.OL;
 const CMPC=2*PDC*C.H, CMPH=2*PDH*C.H;                 // compressor wkv‖wgate（bf16）
 const IWQB=C.QL*C.IHN*C.IHD, IWP=C.H*C.IHN, ICM=4*C.IHD*C.H;   // indexer wq_b / 打分头 / 小压缩器
 const WR=C.H*C.E, EXP3=3*C.H*C.EI;
 const HCPR=(2+C.HC)*C.HC*(C.HC*C.H) + (2+C.HC)*C.HC + 3;   // 一组 mHC：fn[24,28672]+base+scale（fp32）
 const HCHEADP=C.HC*C.HC*C.H + C.HC + 1;
 const AP0=WQA+WQB+WKV+WOA+WOB+C.QL+C.HD+C.NH;
 const ap=t=>t==='sla'?AP0
   :AP0 + (2*(t==='csa'?PDC:PDH)*C.H + (t==='csa'?C.CRC:C.CRH)*(t==='csa'?PDC:PDH) + C.HD)
        + (t==='csa' ? IWQB+IWP+ICM+C.CRC*2*C.IHD+C.IHD : 0);
 const fp=a=>C.E*C.H + C.E + (a?C.AK:C.E)*EXP3 + C.SE*EXP3;   // gate + bias + 激活/全部专家 + shared
 const layP=a=>C.NCSA*ap('csa')+C.NHCA*ap('hca') + C.L*(fp(a)+2*HCPR);
 const mtpP=ap('sla')+fp(false)+2*HCPR+HCHEADP+2*C.H*C.H+3*C.H;   // MTP 无压缩器/indexer（ckpt 实测）
 const mtpPa=ap('sla')+fp(true)+2*HCPR+HCHEADP+2*C.H*C.H+3*C.H;   // 激活口径：MTP 也只走 6+1 专家
 const LIN=2*C.V*C.H + C.H + HCHEADP + layP(true)  + C.MTP*mtpPa; // 激活参数（对账 derive actB 50.65B）
 const TOT=2*C.V*C.H + C.H + HCHEADP + layP(false) + C.MTP*mtpP + C.NHASH*C.V*C.AK;  // + hash 表
 // 官方量化字节：fp8 权重 + 128×128 块 scale；专家 fp4 打包 + 每 32 参数一个 E8M0
 const F8=(r,c)=>r*c+Math.ceil(r/128)*Math.ceil(c/128);
 const F4=(r,c)=>r*c/2+r*(c/32);
 const readAtt=t=>{let s=F8(C.QL,C.H)+F8(QD,C.QL)+F8(C.HD,C.H)+F8(C.OG*C.OL,QD/C.OG)+F8(C.H,C.OG*C.OL)
     + 2*C.QL + 2*C.HD + 4*C.NH;
   const pd=t==='csa'?PDC:PDH, cr=t==='csa'?C.CRC:C.CRH;
   s+=2*(2*pd*C.H) + 4*cr*pd + 2*C.HD;
   if(t==='csa') s+=F8(C.IHN*C.IHD,C.QL)+2*C.IHN*C.H+2*ICM+4*C.CRC*2*C.IHD+2*C.IHD;
   return s;};
 const readMOE=C.AK*(2*F4(C.EI,C.H)+F4(C.H,C.EI)) + 2*F8(C.EI,C.H)+F8(C.H,C.EI) + 2*C.E*C.H + 4*C.E;
 const wBytes=C.NCSA*(readAtt('csa')+2*4*HCPR) + C.NHCA*(readAtt('hca')+2*4*HCPR)
             + C.L*readMOE + 2*C.V*C.H + 4*HCHEADP + 2*C.H;   // lm_head 全表；embed 每 token 只读一行
 // 缓存条目 = 单向量 state_dim=2·coff·head_dim（kv_state‖score_state；coff：CSA 2 / HCA 1）
 // V vLLM compressor.py:207 coff=1+(ratio==4) · :351 state_dim · :232-239 MLAAttentionSpec
 const kvCSA=(2*2*C.HD)*C.DT/C.CRC + (2*2*C.IHD)*C.DT/C.CRC;  // 1024 + 256
 const kvHCA=(2*1*C.HD)*C.DT/C.CRH;                           // 16
 const KVT=C.NCSA*kvCSA + C.NHCA*kvHCA;
 return {
  name:'DeepSeek-V4-Pro（1.6T-A58B）', C, LIN, TOT, wBytes,
  wLabel:'读权重（fp8 注意力 · fp4 专家 · fp32 mHC · lm_head 全表）',
  kvTokTot:KVT, kvRead:st=>st.B*st.SP*KVT/2,
  kvRow:`读缓存（官方 fp8 · 压缩 state）B·S′·${pb(KVT/2)}/token`,
  // 注意力 FLOPs = 4·(nh·head_dim)·条目数（QD 已含 head_dim，不再乘 head_dim）· 12-10 修正：旧式多乘一次 head_dim、且漏了 B·Q
  attFlops:(B,Q,sq)=>B*Q*(C.NCSA*4*QD*(C.WIN + Math.min(sq/C.CRC,C.ITOPK))
                    + C.NHCA*4*QD*(C.WIN + sq/C.CRH)),
  arch:{img:'arch/deepseek-v4-pro.webp',
   note:'图源 <a href="https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro" target="_blank" rel="noopener">deepseek-ai/DeepSeek-V4-Pro</a>（Raschka 图库 2026-12-05 收录）。本页解剖由四层证据链推导：<code>categories/text-gen/models/deepseek/deepseek-v4-pro/source_evidence.md</code> + <code>tooling/derive_deepseek_v4_pro.py</code>（145,116 个张量、98 个张量类，字节对账 <b>diff 0</b>，不下载权重）。',
   pipe:{img:'arch/deepseek-v4-pro-pipeline.png',note:'自绘前向管线图 · 61 层全部带 KV 压缩器：CSA×30（4:1 重叠压缩 + Indexer 选 Top-1024 组）/ HCA×31（128:1）· mHC 4 流双随机残差（Sinkhorn×20 · 塔顶 hc_head）· 384 选 6+1（前 3 层 hash 查表 tid2eid）· 分组低秩输出 · 左 = 主管线（每盒装计算式/矩阵流/weight/flops，四带 p/a/o/f）、旁路虚线卡 = 两级压缩 KV / hash-MoE / MTP，右 = 实测证据栏（参数拆解 · 每 token 缓存 · MoE 与量化 · mHC · 字节对账 diff 0 · 锚点）—— 数字与本页卡片、。<a href="https://github.com/glorysdj/hangshi/blob/main/assets/deepseek-v4-pro-pipeline.excalidraw" target="_blank" rel="noopener">excalidraw 源（可编辑）</a>'}},
  REF:{T:{f:'transformers:src/transformers/models/deepseek_v4/modeling_deepseek_v4.py',sha:'ed2cd1f4 2026-12-08'},
       V:{f:'vllm:vllm/models/deepseek_v4/nvidia/model.py（+attention·compressor·sparse_mla·mtp·dspark）',sha:'75b6ad67 2026-12-08'},
       S:{f:'sglang:python/sglang/srt/models/deepseek_v4.py（+layers/attention/dsv4/·deepseek_v4_mhc.py）',sha:'3d4f0658 2026-12-08'}},
  chips:['H=7168','layers=61','heads=128 · kv_heads=1','head_dim=512（rope 64）','q_lora=1536',
   'o_lora=1024 · o_groups=16','CSA rate 4 ×30 · HCA rate 128 ×31','sliding_window=128',
   'indexer 64×128 · top-1024','experts=384（选 6）+1 shared','moe_inter=3072',
   'sqrtsoftplus · noaux_tc · ×2.5','swiglu_limit=10','前 3 层 hash-MoE','hc_mult=4 · sinkhorn×20',
   'MTP×1','vocab=129280 · untied','专家 fp4 · 其余 fp8(128×128)','ctx=1M（YaRN×16）',
   'θ=1e4 · compress θ=1.6e5'],
  flownote:'注：官方权重是 fp8(128×128 块)+专家 fp4+norm/ape/mHC/sink fp32 混合，FLOPs 按参数量算（2·B·S·激活参数），字节口径见 decode 卡（与 ckpt total_size diff 0）。注意力 FLOPs 为近似口径：每查询 = 滑窗 128 + 至多 index_topk=1024 条压缩条目（条目宽按存储 1024/512 维计），Indexer 打分的小 GEMM 计入线性项；Embedding 查表每 token 只读一行，lm_head 按全表读；MTP 层不在解剖路径内。',
  bands:[
   {cls:'p',n:6,h:`mHC 塌缩成 1 流 + attn norm + MLA 压缩投影（q_a∥wkv→q_b）· partial RoPE 64/512 · 每层两组 mHC 各 ${p(HCPR)}（fp32）`},
   {cls:'a',n:4,h:`压缩稀疏注意力：Compressor（CSA 4:1 重叠双序列 / HCA 128:1）→ Indexer 选 Top-1024 组 → 滑窗+选块 attention → o_a 分组低秩(16×1024)+o_b`},
   {cls:'o',n:2,h:`mHC 注回 4 流（post=2·sigmoid · comb softmax→Sinkhorn×20）+ ffn norm`},
   {cls:'f',n:6,h:`MoE：sqrtsoftplus top-6 + 1 shared（fp4 专家 · clamped SwiGLU）· 前 3 层查 tid2eid[V,6] · 每层激活 ${p(fp(true))}`}],
  head:st=>`Transformer 层 × ${C.L} · CSA ${C.NCSA}（4:1 压缩 + Indexer）· HCA ${C.NHCA}（128:1）· 前 ${C.NHASH} 层 hash-MoE · `+
    `残差是 ${C.HC} 条 ${C.H} 宽 mHC 流（4×7168=${C.HC*C.H}） · `+
    (st.mode==='prefill'?`S=${st.S}（因果平均 S̄=${st.S/2}）`:`查询长度 1，S′=${st.SP}`),
  rows(st){
  const pre=st.mode==='prefill', Q=pre?'S':'1', Sq=pre?st.S:1, Sbar=pre?st.S/2:st.SP;
  const B=st.B, b=q=>`[${B},${q},${C.H}]`;
  const R=(g,kind,nm,calc,shp,fl,rf,note,par)=>({g,kind,nm,calc,shp,fl,rf,note,par});
  const attCsa=B*Sq*4*QD*(C.WIN + Math.min(Sbar/C.CRC,C.ITOPK));
  const attHca=B*Sq*4*QD*(C.WIN + Sbar/C.CRH);
  return [
    R('pre','io','input_ids','',
      `int64 [B,${Q}]`,
      'tokenize 之后',null,'取值 0..129279（config.vocab_size）；无 matmul'),
    R('pre','lookup','Embedding 查表','eₜ = E[t]（按 token id 取第 t 行）',
      `[B,${Q}] →gather(E)→ e ${b(Q)}`,
      `weight = ${C.V}×${C.H} = ${p(C.V*C.H)}`,
      {T:'1069 embed_tokens · 1100',V:'894 / 964',S:'4026 embed_tokens'},'config untied：lm_head 不共享；embed 是 BF16；gather 查表，每 token 只读一行'),
    R('pre','rope','RoPE cos/sin 预计算','主：θ=10000 · 压缩键：θ=160000 + YaRN×16',
      `[B,${Q},64] ×2（main / compress 两套）`,
      'flops = 可忽略（循环外一次算好）',
      {T:'configuration :286-296 main/compress · 调用 1130-1131'},'partial RoPE：512 维里只有 64 维旋转（qk_rope_head_dim=64）；CSA/HCA 压缩键用 compress θ，主注意力用 rope_theta'),
    R('L','norm','mHC：4 流 → 1 流（塌缩）','x̂ = pre ⊙ x̃ · pre = sigmoid(fn·RMSNorm(x))+ε',
      `x [B,${Q},${C.HC*C.H}]⊗fnᵀ[28672,24]→ [B,${Q},24]（pre4∥post4∥comb16）→ 塌缩 1 流 ${b(Q)}`,
      `weight = fn ${(2+C.HC)*C.HC}×${C.HC*C.H} fp32 = ${p((2+C.HC)*C.HC*C.HC*C.H)}（每层 attn/ffn 两组）`,
      {T:'680 HyperConnection · 调用 962',V:'632-668 hc_attn_* · 699-734 fused mHC',S:'models/deepseek_v4_mhc.py（融合）'},
      'mHC 取代普通残差：残差是 hc_mult=4 条 7168 宽流；UnweightedRMSNorm 后投影出 pre/post/comb（eps=1e-6）'),
    R('L','norm','attn RMSNorm','y = x·γ / √(mean(x²)+ε)',`${b(Q)} → 同 shape`,`γ ${C.H}（fp32）`,
      {T:'963 attn_norm'},'eps=1e-6；逐元素，无 matmul'),
    R('L','proj','q_a_proj + q_norm','q̂ = x·W_qaᵀ → RMSNorm(q̂)',`x [B,${Q},7168]⊗W_qaᵀ[7168,1536]→ q̂ [B,${Q},1536] →q_norm→`,
      `weight = 7168×1536 = ${p(WQA)} \nflops = 2·S·7168·1536 = ${pf(2*B*Sq*WQA)}`,
      {T:'600 self.wq_a · 611 q_norm',S:'1126 wq_a'},
      'MLA 家族：先把 7168 压到 1536 latent','mla'),
    R('L','proj','wkv + kv_norm（单 KV 头）','c = x·W_kvᵀ → RMSNorm(c)',`x [B,${Q},7168]⊗W_kvᵀ[7168,512]→ c [B,${Q},512]`,
      `weight = 7168×512 = ${p(WKV)} \nflops = 2·S·7168·512 = ${pf(2*B*Sq*WKV)}`,
      {T:'602 wkv · kv_norm',S:'1133 wkv'},
      'num_key_value_heads=1：一个 512 维 latent 广播给 128 个头','mla'),
    R('L','proj','q_b_proj + q_norm','q = q̂·W_qbᵀ → RMSNorm',`q̂ [B,${Q},1536]⊗W_qbᵀ[1536,65536]→ q [B,${Q},65536]（128 头 ×512）`,
      `weight = 1536×65536 = ${p(WQB)} \nflops = 2·S·1536·65536 = ${pf(2*B*Sq*WQB)}`,
      {T:'604 wq_b',S:'1141 wq_b'},'每头 512 维，其中只有 64 维带 RoPE'),
    R('L','rope','partial RoPE（主注意力）','q′ = q·cos + rot(q₆₄)·sin',
      `[B,128,${Q},512] 只转 64 维`,
      'flops = 可忽略',
      {T:'1130 main rope'},'θ=1e4；压缩键另用 θ=1.6e5（YaRN×16）'),
    R('L','attn','Compressor：每 m 个 token 压成一条 KV','k̄‖v̄ = RMSNorm(W_kv·x ‖ W_g·x) ⊙ (ape + RoPE_compress)',
      `x [B,${Q},7168]⊗[7168,1024]×2→ CSA 每 4 token 1 条 [B,${Q}/4,1024]（重叠双序列 Ca‖Cb）· HCA ⊗[7168,512]×2→ 每 128 token 1 条 [B,${Q}/128,512]`,
      `weight = CSA 2×1024×7168 = ${p(CMPC)} · HCA 2×512×7168 = ${p(CMPH)}（bf16）+ ape fp32 \nflops = 2·S·7168·2048 = ${pf(2*B*Sq*CMPC)}（CSA 层）`,
      {T:'452 Compressor（docstring 4-token 示例）· 963 调用',V:'compressor.py:262 DeepseekCompressor · :187 StateCache',S:'1550 compressor · layers/attention/dsv4/compressor.py'},
      '61 层全部带压缩器；CSA projection_dim=2·head_dim（重叠），HCA=head_dim；缓存每条目只存 1 个向量 state_dim=2·coff·head_dim（CSA 2048 / HCA 1024 维 = kv_state‖score_state，vLLM compressor.py:232-239）'),
    R('L','attn','Indexer 打分 → Top-1024 组（仅 CSA 层）','s = (W_s·x)·Ŵᵢ/√64 · 选 index_topk=1024 条压缩条目',
      `q̂ [B,${Q},1536]⊗W_ibᵀ[1536,8192]→ [B,${Q},64×128] · 与自带小压缩器键打分 →top-1024→ idx`,
      `weight = wq_b 8192×1536 + weights_proj 64×7168 + 小压缩器 4×256×7168 = ${p(IWQB+IWP+ICM)} \nflops = 可忽略（小 GEMM）`,
      {T:'370 Indexer · select_topk_indices 186',V:'sparse_mla.py:42 SparseMLABackend',S:'78 C4Indexer · 1563 indexer'},
      '给 attention 选块，不改 attention 本身；30 个 CSA 层各有独立小压缩器（index_head_dim=128）'),
    R('L','attn','Attention：滑窗 128 + 选中压缩条目 + attn_sink','A = softmax(QKᵀ/√512 + sink) · O = A·V',
      `Q [B,128,${Q},512]⊗K（压缩条目 state_dim：CSA 2048 / HCA 1024 维，取 kv_state 半段）→ scores →softmax→ ⊗V→ O [B,128,${Q},512]`,
      `flops ≈ CSA 4·B·Q·65536·(128 + min(S̄/4,1024)) = ${pf(attCsa)} · HCA ${pf(attHca)}（条目数已含 head_dim 于 65536=nh·head_dim；S̄：因果取 S/2、decode 取 S′）`,
      {T:'610 attn_sink · 979 调用',V:'attention.py:137 Attention · :176 forward_mqa',S:'1010 MqaAttentionBase · 1464 MQALayer'},
      '不扫全序列：滑窗 + Top-1024 条压缩 KV；attn_sink[128] fp32 给每头一个可学习 sink'),
    R('L','proj','o_a 分组低秩 + o_b','o → 16 组 ×(4096→1024) → concat 16384 → ⊗W_obᵀ → y',
      `O [B,${Q},65536]⊗W_oaᵀ→ [B,${Q},16384]⊗W_obᵀ[16384,7168]→ y ${b(Q)}`,
      `weight = wo_a ${p(WOA)}（16 组 GroupedLinear）+ wo_b ${p(WOB)} \nflops = 2·S·(65536·1024 + 16384·7168) = ${pf(2*B*Sq*(QD*C.OL+C.OG*C.OL*C.H))}`,
      {T:'606-608 wo_a（GroupedLinear）· wo_b',S:'1150 wo_a · 1181 wo_b'},
      'o_groups=16 · o_lora=1024：输出投影也走低秩，省一半输出 GEMM'),
    R('L','elem','mHC 注回 4 流（Sinkhorn×20）','x⁺ = post⊙x_sub + combᵀ·x · post = 2·sigmoid · comb = softmax→Sinkhorn(20)',
      `1 流 [B,${Q},7168] → 4 流 [B,${Q},28672]`,
      '逐元素 + 每 token 一次 24×24 Sinkhorn（行列交替归一 20 轮）',
      {T:'680-780 · 771-776 sinkhorn',V:'699-734 fused mHC',S:'models/deepseek_v4_mhc.py'},
      'comb 被约束成近似双随机矩阵（行列和≈1），保住多条残差流的数值稳定'),
    R('L','norm','ffn RMSNorm','y = x⁺₁·γ / √(mean(x²)+ε)',`${b(Q)} → 同 shape`,`γ ${C.H}（fp32）`,
      {T:'979 ffn_norm'},'逐元素，无 matmul'),
    R('L','moe','MoE 路由（top-6 · 前 3 层查表）','hash 层：e = tid2eid[t]（冻结表）· 其余：s = √softplus(x·W_r) → top-6 → 归一 ×2.5',
      `hash：[B,${Q}] →gather(tid2eid)→ 6 专家 id · 其余：x [B,${Q},7168]⊗W_rᵀ[7168,384]→ logits →top-6→ w [B,${Q},6]`,
      `weight = gate 384×7168 bf16 = ${p(WR)} · tid2eid [129280,6] I64（仅 3 层，无 gate.bias） \nflops = 可忽略（小 GEMM / 查表）`,
      {T:'863 TopKRouter · 884 HashRouter',V:'276 GateLinear · 300 tid2eid',S:'114 FusedMoE'},
      'ckpt 不含 e_score_correction_bias（推理期 bias=0）；hash-MoE 是训练期产物，推理只查表'),
    R('L','moe','routed experts gate/up（fp4）','g = x·W_gᵀ · u = x·W_uᵀ',
      `x⊗W_gᵀ[7168,3072]→ [B,${Q},3072] ×6（每 token 6 个路由专家）`,
      `weight = 每专家 3×7168×3072 = ${p(EXP3)}（fp4 打包 ≈0.5 B/参数 + 每 32 参数一个 E8M0） \nflops = 2·S·6×2×7168·3072 = ${pf(2*B*Sq*2*C.AK*C.H*C.EI)}`,
      {T:'821 Experts · 909 SparseMoeBlock',V:'432/447 FusedMoEFactory',S:'114 FusedMoE'},
      'expert_dtype=fp4：384 个专家里每 token 只读 6+1 份','gu'),
    R('L','elem','SiLU(clamp≤10) × clamp(±10)','h = SiLU(clamp(g,≤10)) ⊙ clamp(u,±10)',
      `[B,${Q},3072] ×6 · 逐元素`,
      '逐元素（swiglu_limit=10）',
      {T:'812-816 swiglu_limit · 855-861'},'clamped SwiGLU：先夹再激活，fp4 大模型稳训练/稳推理','gu'),
    R('L','moe','down ×6 + shared + 路由加权求和','m = Σᵢ wᵢ·(hᵢ·W_dᵀ) + shared(x)（fp8）',
      `h [B,${Q},3072]×6⊗W_dᵀ[3072,7168]→ Σw→ m ${b(Q)}`,
      `weight = 每专家 down 7168×3072 = ${p(C.H*C.EI)} · shared 3×7168×3072 = ${p(C.SE*EXP3)}（fp8） \nflops = 2·S·(6+1)·7168·3072 = ${pf(2*B*Sq*(C.AK+C.SE)*C.H*C.EI)}`,
      {T:'821 down · 909 SparseMoeBlock',V:'212 MoE · 432/447',S:'114'},
      '激活 6+1/384：这是 A58B 标称的来源（按 top-6 推导激活 50.65B，见证据链「推断」）'),
    R('L','norm','mHC(ffn)：4 流 → 1 流','同 attn 侧塌缩（pre = sigmoid+ε）',
      `x [B,${Q},28672]⊗fnᵀ[28672,24]→ 1 流 ${b(Q)}`,
      `weight = 与 attn 侧同形 ${p((2+C.HC)*C.HC*C.HC*C.H)}`,
      {T:'980 ffn_hc'},'ffn 子层前后各一组 mHC；每层共 2 组'),
    R('L','elem','mHC(ffn) 注回 4 流','x⁺ = post⊙m + combᵀ·x（Sinkhorn×20）',
      `1 流 [B,${Q},7168] → 4 流 [B,${Q},28672]`,
      '逐元素 + 24×24 Sinkhorn',
      {T:'981 ffn_hc',V:'699-734 fused',S:'deepseek_v4_mhc.py'},''),
    R('post','norm','hc_head：4 流 → H + final RMSNorm','h = hc_head(x)（fn[4,28672] 塌缩）→ RMSNorm(h)·γ',
      `[B,${Q},28672] → ${b(Q)} → RMSNorm`,
      `weight = fn 4×${C.HC*C.H} = ${p(C.HC*C.HC*C.H)}（fp32）+ γ ${C.H}`,
      {T:'1076 hc_head · 1145 norm(hc_head(…)) · 783'},'把 4 条残差流收回到 1 条，再进 lm_head'),
    R('post','head','lm_head','logits = h·W_lmᵀ',`h [B,${Q},${C.H}]⊗W_lmᵀ[${C.H},${C.V}]→ logits [B,${Q},${C.V}]`,
      `weight = ${C.H}×${C.V} = ${p(C.H*C.V)} \nflops = 2·S·${C.H}·${C.V} = ${pf(2*B*Sq*C.H*C.V)}`,
      {T:'1232 lm_head · 1286',V:'1386 ParallelLMHead · 1416',S:'4996 ForCausalLM · 5072 lm_head'},
      'MTP 层（num_nextn_predict_layers=1）另带 e_proj‖h_proj[7168,7168] fp8 + enorm/hnorm，无压缩器；推理解剖不计'),
    R('post','io','logits → 采样','p = softmax(logits/T) · top-k/top-p 重采样',
      `logits [B,${Q},${C.V}]`,
      'softmax/top-p/top-k',null,'vLLM/SGLang 的 sampler 在调度层；MTP 草稿可选，不在本解剖路径'),
  ];},
  paramTable(){return `
<tr><td>Embedding V×H（bf16）</td><td class="num">${p(C.V*C.H)}</td></tr>
<tr><td>每 CSA 层 attention（MLA+压缩器+Indexer）</td><td class="num">${p(ap('csa'))}</td></tr>
<tr><td>每 HCA 层 attention（MLA+压缩器）</td><td class="num">${p(ap('hca'))}</td></tr>
<tr><td>每层 mHC ×2 组（fp32）</td><td class="num">${p(2*HCPR)}</td></tr>
<tr><td>每层 MoE（384 路由+1 共享+gate）</td><td class="num">${p(fp(false))}</td></tr>
<tr><td>× 61 层小计（30 CSA + 31 HCA）</td><td class="num">${p(layP(false))}</td></tr>
<tr><td>hash 路由表 3×[V,6]（I64）</td><td class="num">${p(C.NHASH*C.V*C.AK)}</td></tr>
<tr><td>MTP 层（无压缩器）</td><td class="num">${p(mtpP)}</td></tr>
<tr><td>hc_head + lm_head + norm</td><td class="num">${p(HCHEADP+C.H*C.V+C.H)}</td></tr>
<tr><td><b>总参数（对官方 1.6T）</b></td><td class="num"><b>${(TOT/1e9).toFixed(2)}B</b></td></tr>
<tr><td>激活参数（top-6 · 含 embed/lm_head/MTP）</td><td class="num">${p(LIN)}（官方标 A58B，见证据链「推断」）</td></tr>
<tr><td>ckpt 字节（fp8+fp4 混合 · 145,116 张量）</td><td class="num">${pb(864704792696)} · diff 0</td></tr>`;},
  kvTable(st){const v3=61*(512+64)*2;return `
<tr><td>CSA 层 每 token：压缩 state 1024 + Indexer state 256</td><td class="num">${pb(kvCSA)}</td></tr>
<tr><td>HCA 层 每 token（128:1 · state 1024 维/条）</td><td class="num">${pb(kvHCA)}</td></tr>
<tr><td>全 61 层（bf16 口径）</td><td class="num">${pb(KVT)}/token</td></tr>
<tr><td>官方 fp8 缓存口径</td><td class="num">${pb(KVT/2)}/token</td></tr>
<tr><td>S′=${st.SP} 时</td><td class="num">${pb(st.SP*KVT/2)}（fp8）</td></tr>
<tr><td>拉满 ctx=${C.CTX.toLocaleString('en-US')}</td><td class="num">${pb(C.CTX*KVT/2)}/条序列（fp8）</td></tr>
<tr><td>对照 DeepSeek-V3（MLA latent 576，不压缩）</td><td class="num">${pb(v3)}/token → ×${(v3/(KVT/2)).toFixed(1)}</td></tr>`;}
 };
}

function dsv41fModel(){
 const C={H:5120,L:40,NH:64,NKV:1,HD:512,QL:1280,OL:1024,OG:8,PE:64,
          E:384,AK:6,SE:1,EI:2304,IHN:32,IHD:128,ITOPK:512,WIN:128,
          KVS:[2,8,14,20],IDXS:[2,8,14,20,24,28,32,36],ENG:[1,14],ENN:[384006168,384016682],
          NGN:4,NGH:8,NHD:256,HC:4,SK:20,MTP:3,ME:128,MAK:3,MRK:256,
          V:129280,DT:2,CTX:1048576,HB:32};   // HB：fp8 权重块 32×32（V4-Pro 是 128）
 const RAT=[0,0,...Array(18).fill(2),...Array(20).fill(1)];   // compress_ratios[:40]
 const QD=C.NH*C.HD;
 const WQA=C.H*C.QL, WQB=C.QL*QD, WKV=C.H*C.HD, WOA=C.OL*QD, WOB=C.H*C.OG*C.OL;
 const IWQB=C.QL*C.IHN*C.IHD, IWP=C.H*C.IHN, IWK=C.IHD*C.HD;
 const WR=C.H*C.E, EXP3=3*C.H*C.EI;
 const HCPR=(2+C.HC)*C.HC*(C.HC*C.H) + (2+C.HC)*C.HC + 3;     // fn[24,20480]+base+scale（fp32）
 const ENGP=n=>n*C.NHD + ((C.NGN-1)*C.NGH*C.NHD)*(C.H*(C.HC+1)) + 2*C.HC*C.H;   // 表+wkv+q/k
 const ENG_TABLE=C.ENN.reduce((s,n)=>s+n*C.NHD,0);
 const ap0=WQA+WQB+WKV+WOA+WOB+C.QL+C.HD+C.NH;
 const compP=i=>(RAT[i]>1?2:1)*C.HD*C.H + C.HD;                        // ratio=1 无 wgate
 const idxP=i=>IWQB+IWP+(C.KVS.includes(i)?IWK+C.IHD:0);
 const fp=(a,e)=>{const EE=e||C.E, A=a?(e?C.MAK:C.AK):EE;
   return EE*C.H + 2*EE + A*EXP3 + C.SE*EXP3;};
 const layP=a=>RAT.reduce((s,r,i)=>s + ap0 + (C.KVS.includes(i)?compP(i):0)
   + (C.IDXS.includes(i)?idxP(i):0) + fp(a) + 2*HCPR + (C.ENG.includes(i)?ENGP(C.ENN[C.ENG.indexOf(i)]):0), 0);
 const mtpP=ap0+fp(false,C.ME)+2*HCPR, mtpPa=ap0+fp(true,C.ME)+2*HCPR;
 const mainP=C.H*C.MTP*C.H + 2*C.H;                    // mtp.0 main_proj[5120,15360] + main_norm
 const mkvP=2*C.V*C.MRK + (C.H+C.MRK);                 // mtp.2 markov_head + confidence_head
 const TOT=2*C.V*C.H + C.H + layP(false) + C.MTP*mtpP + mainP + mkvP;
 const LIN=2*C.V*C.H + C.H + layP(true) - ENG_TABLE;   // 主干激活（= derive actB_no_mtp 16.79B；Engram 表是 gather，不计 FLOPs）
 // 官方量化字节：fp8 块 32×32；专家 fp4 打包 + 每 32 参数一个 E8M0
 const F8=(r,c)=>r*c+Math.ceil(r/C.HB)*Math.ceil(c/C.HB);
 const P4W=(r,c)=>r*c/2, P4S=(r,c)=>r*(c/32);
 const readAtt=F8(C.QL,C.H)+F8(QD,C.QL)+F8(C.HD,C.H)+F8(C.OG*C.OL,QD/C.OG)+F8(C.H,C.OG*C.OL)
             + 2*C.QL + 2*C.HD + 4*C.NH + 2*4*HCPR;
 const readMOE=C.AK*(2*P4W(C.EI,C.H)+P4W(C.H,C.EI)) + 2*P4S(C.EI,C.H)+P4S(C.H,C.EI)
             + 2*F8(C.EI,C.H)+F8(C.H,C.EI) + 2*C.E*C.H + 8*C.E;
 const wBytes=C.L*(readAtt+readMOE)
   + C.KVS.reduce((s,i)=>s + 2*((RAT[i]>1?2:1)*C.HD*C.H) + 2*C.HD, 0)
   + C.IDXS.reduce((s,i)=>s + F8(C.IHN*C.IHD,C.QL) + 2*C.IHN*C.H
        + (C.KVS.includes(i)? 2*IWK + 2*C.IHD : 0), 0)
   + C.ENG.reduce((s,i)=>{const inf=(C.NGN-1)*C.NGH*C.NHD, outf=C.H*(C.HC+1);
       return s + F8(outf,inf) + 4*C.HC*C.H + (C.NGN-1)*C.NGH*C.NHD;}, 0)
   + 2*C.V*C.H;                                        // lm_head 全表；embed 只读一行
 const kvSrc=C.KVS.reduce((s,i)=>s + (RAT[i]>1?2:1)*C.HD*C.DT/RAT[i], 0);        // 4096
 const kvIdx=C.IDXS.reduce((s,i)=>s + C.IHD*C.DT/RAT[i], 0);                     // 1664
 const KVT=kvSrc+kvIdx;
 // 每层实际读哪一层压缩出的 KV：复用 max(s ≤ i) 的 KV 源层
 const SR=RAT.map((_,i)=>{const s=C.KVS.filter(x=>x<=i); return s.length? RAT[s[s.length-1]] : 0;});
 // 注意力 FLOPs = 4·(nh·head_dim)·条目数（QD=32768 已含 head_dim）
 const attOne=(sq,i)=>4*QD*(C.WIN + (SR[i]? Math.min(sq/SR[i],C.ITOPK) : 0));
 return {
  name:'DeepSeek-V4.1-Flash（552B-A18B）', C, LIN, TOT, wBytes,
  wLabel:'读权重（fp8 注意力 · fp4 专家 · fp32 mHC · 只 4/8 层读压缩器/Indexer）',
  kvTokTot:KVT, kvRead:st=>st.B*st.SP*KVT/2,
  kvRow:`读缓存（官方 fp8 · 只 4 层存 KV）B·S′·${pb(KVT/2)}/token`,
  attFlops:(B,Q,sq)=>B*Q*RAT.reduce((s,_,i)=>s+attOne(sq,i),0),
  arch:{img:'arch/deepseek-v4-1-flash.webp',
   note:'图源 <a href="https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash" target="_blank" rel="noopener">deepseek-ai/DeepSeek-V4.1-Flash</a>（Raschka 图库 2026-12-05 收录）。解剖由四层证据链推导：<code>categories/text-gen/models/deepseek/deepseek-v4-1-flash/source_evidence.md</code> + <code>tooling/derive_deepseek_v41_flash.py</code>（96,085 个张量、120 个张量类，字节对账 <b>diff 0</b>，不下载权重）。<b>transformers main 未支持 deepseek_v41</b>（2026-12-10 复查），锚点只有 vLLM/SGLang。',
   pipe:{img:'arch/deepseek-v4-1-flash-pipeline.png',note:'自绘前向管线图 · 40 层里只有 4 个 KV 源层带压缩器（ratio 2×18 / ratio 1×20）+ 8 个 Index 源层，其余层复用 max(s≤i) 的缓存；Engram n-gram 记忆表只在第 1、14 层（196.6B 参数，gather 查表）；mHC 4 流但没有 hc_head；384 选 6+1（gate.bias + bias_vl，无 hash-MoE）；MTP×3 = DSpark 草稿塔 · 左 = 主管线（每盒装计算式/矩阵流/weight/flops，四带 p/a/o/f）+ 旁路虚线卡（源层复用 / Engram / DSpark），右 = 实测证据栏（参数拆解 · 每 token 缓存 · MoE 与量化 · mHC · 每 token 速览 · 552B/A18B 口径复现 · 锚点）—— 数字与本页卡片、derive 脚本同一套。<a href="https://github.com/glorysdj/hangshi/blob/main/assets/deepseek-v4-1-flash-pipeline.excalidraw" target="_blank" rel="noopener">excalidraw 源（可编辑）</a>'}},
  REF:{V:{f:'vllm:vllm/models/deepseek_v41/（attention·compressor·sparse_mla·nvidia/model·nvidia/dspark·common/engram）',sha:'75b6ad67 2026-12-08'},
       S:{f:'sglang:python/sglang/srt/models/deepseek_v4.py（+layers/engram.py·layers/attention/dsv4/）',sha:'3d4f0658 2026-12-08（engram.py @be2cd8ae 12-10）'}},
  chips:['H=5120','layers=40','heads=64 · kv_heads=1','head_dim=512（rope 64）','q_lora=1280',
   'o_lora=1024 · o_groups=8','KV 源层 2/8/14/20 · Index 源层 ×8','ratio 2×18 · ratio 1×20 · 无压缩×2',
   'sliding_window=128','indexer 32×128 · top-512','experts=384（选 6）+1 shared','moe_inter=2304',
   'sqrtsoftplus · noaux_tc · ×1.5','gate.bias + gate.bias_vl','swiglu_limit=10','hc_mult=4 · sinkhorn×20（无 hc_head）',
   'Engram 第 1、14 层 · 表 3.84 亿行 ×2','MTP×3（DSpark · 128 专家 top-3）','专家 fp4 · fp8 块 32×32',
   'ctx=1M（YaRN×16）','多模态：vision 32×1024 + aligner'],
  flownote:'注：官方权重 fp8（32×32 块）+ 专家 fp4 + norm/hc/sink/bias fp32·bf16 混合；FLOPs 按参数量算（2·B·S·激活参数），字节口径见 decode 卡（与 ckpt total_size diff 0）。40 层里只有 4 层自带压缩器、8 层自带 Indexer，其余层复用 max(s≤i) 的源层缓存——所以压缩器/Indexer 的权重与 KV 都只按源层计。Engram 大表（196.6B 参数）是 gather 查表：每 token 只读 (n−1)·n_heads=24 行，不计入激活 FLOPs。注意力 FLOPs 为近似口径：每层 4·(nh·head_dim)·条目数，条目 = 滑窗 128 + 至多 index_topk=512 条压缩条目。线性 FLOPs 只数主干 40 层（= 16.79B/token，对账 derive actB_no_mtp）；MTP/DSpark 草稿塔不在主干解剖路径，其激活 0.81B 只计入参数卡的 A18B 口径。',
  bands:[
   {cls:'p',n:6,h:`mHC 塌缩 + attn norm + MLA 压缩投影（vLLM 把 q_a∥wkv 融成 fused_wqa_wkv）· partial RoPE 64/512 · 每层两组 mHC 各 ${p(HCPR)}（fp32）`},
   {cls:'a',n:4,h:`压缩稀疏注意力：Compressor（只在 KV 源层 2/8/14/20；ratio 2 带 wgate，ratio 1 没有）→ Indexer（8 层）选 Top-512 组 → 滑窗+选块 → o_a 分组低秩(8×1024)+o_b`},
   {cls:'o',n:2,h:`mHC 注回 4 流（post=2·sigmoid · comb softmax→Sinkhorn×20）+ ffn norm`},
   {cls:'f',n:6,h:`Engram（仅第 1、14 层）+ MoE：sqrtsoftplus top-6 + 1 shared（fp4 · clamped SwiGLU · bias 与 bias_vl）· 每层激活 ${p(fp(true))}`}],
  head:st=>`Transformer 层 × ${C.L} · KV 源层 ${C.KVS.join('/')}（ratio 2 或 1）· 其余层复用最近源层的压缩 KV · `+
    `Index 源层 ×${C.IDXS.length} · Engram 在第 ${C.ENG.join('、')} 层 · 残差是 ${C.HC} 条 ${C.H} 宽 mHC 流 · `+
    (st.mode==='prefill'?`S=${st.S}（因果平均 S̄=${st.S/2}）`:`查询长度 1，S′=${st.SP}`),
  rows(st){
  const pre=st.mode==='prefill', Q=pre?'S':'1', Sq=pre?st.S:1, Sbar=pre?st.S/2:st.SP;
  const B=st.B, b=q=>`[${B},${q},${C.H}]`;
  const R=(g,kind,nm,calc,shp,fl,rf,note,par)=>({g,kind,nm,calc,shp,fl,rf,note,par});
  return [
    R('pre','io','input_ids','',
      `int64 [B,${Q}]`,
      'tokenize 之后',null,'取值 0..129279；多模态时 image_token_id=129264 的槽位由 vision+aligner 填'),
    R('pre','lookup','Embedding 查表','eₜ = E[t]（按 token id 取第 t 行）',
      `[B,${Q}] →gather(E)→ e ${b(Q)}`,
      `weight = ${C.V}×${C.H} = ${p(C.V*C.H)}`,
      {V:'nvidia/model.py:965 VocabParallelEmbedding',S:'4026 embed_tokens'},'config untied；embed 是 BF16；gather 查表，每 token 只读一行'),
    R('pre','rope','RoPE cos/sin 预计算','主：θ=10000 · 压缩键：θ=160000 + YaRN×16',
      `[B,${Q},64] ×2（main / compress 两套）`,
      'flops = 可忽略（循环外一次算好）',
      {V:'common/rope.py',S:'get_rope wrapper（deepseek_v4.py）'},'partial RoPE：512 维里只有 64 维旋转；压缩键另用 compress_rope_theta=1.6e5'),
    R('L','norm','mHC：4 流 → 1 流（塌缩）','x̂ = pre ⊙ x̃ · pre = sigmoid(fn·RMSNorm(x))+ε',
      `x [B,${Q},${C.HC*C.H}]⊗fnᵀ[20480,24]→ [B,${Q},24]（pre4∥post4∥comb16）→ 塌缩 1 流 ${b(Q)}`,
      `weight = fn ${(2+C.HC)*C.HC}×${C.HC*C.H} fp32 = ${p((2+C.HC)*C.HC*C.HC*C.H)}（每层 attn/ffn 两组）`,
      {V:'nvidia/model.py:378-426（层构造）· amd/mhc.py',S:'deepseek_v4_mhc.py（融合 mHC）'},
      'mHC 取代普通残差：4 条 5120 宽流；与 V4-Pro 同一套（fn[24,20480]）'),
    R('L','norm','attn RMSNorm','y = x·γ / √(mean(x²)+ε)',`${b(Q)} → 同 shape`,`γ ${C.H}（fp32）`,
      {S:'1010 MqaAttentionBase 内 attn_norm'},'rms_norm_eps=1e-20（config）；逐元素，无 matmul'),
    R('L','proj','q_a_proj + q_norm','q̂ = x·W_qaᵀ → RMSNorm(q̂)',`x [B,${Q},5120]⊗W_qaᵀ[5120,1280]→ q̂ [B,${Q},1280] →q_norm→`,
      `weight = 5120×1280 = ${p(WQA)} \nflops = 2·S·5120·1280 = ${pf(2*B*Sq*WQA)}`,
      {V:'attention.py:472 fused_wqa_wkv（与 wkv 融成一次 GEMM）',S:'1126 wq_a'},
      'vLLM 把 q_a 与 wkv 融成一个 MergedColumnParallelLinear','mla'),
    R('L','proj','wkv + kv_norm（单 KV 头）','c = x·W_kvᵀ → RMSNorm(c)',`x [B,${Q},5120]⊗W_kvᵀ[5120,512]→ c [B,${Q},512]`,
      `weight = 5120×512 = ${p(WKV)} \nflops = 2·S·5120·512 = ${pf(2*B*Sq*WKV)}`,
      {V:'attention.py:472 fused_wqa_wkv',S:'1133 wkv'},
      'kv_heads=1：一个 512 维 latent 广播给 64 个头','mla'),
    R('L','proj','q_b_proj','q = q̂·W_qbᵀ',`q̂ [B,${Q},1280]⊗W_qbᵀ[1280,32768]→ q [B,${Q},32768]（64 头 ×512）`,
      `weight = 1280×32768 = ${p(WQB)} \nflops = 2·S·1280·32768 = ${pf(2*B*Sq*WQB)}`,
      {V:'attention.py:481 wq_b',S:'1141 wq_b'},'每头 512 维，只有 64 维带 RoPE'),
    R('L','rope','partial RoPE（主注意力）','q′ = q·cos + rot(q₆₄)·sin',
      `[B,64,${Q},512] 只转 64 维`,
      'flops = 可忽略',
      {V:'common/rope.py'},'θ=1e4；压缩键 θ=1.6e5（YaRN×16）'),
    R('L','attn','Compressor（仅 KV 源层 2/8/14/20）','k̄‖s̄ = RMSNorm(W_kv·x ‖ W_g·x) ⊙ (RoPE_compress)',
      `ratio=2（层 2-19）：x⊗[5120,512]×2→ 每 2 token 1 条 state 1024 维 · ratio=1（层 20）：只有 wkv、无 wgate → 每 token 1 条 512 维`,
      `weight = wkv 512×5120 + wgate（仅 ratio>1）= ${p(compP(2))} / ${p(compP(20))}（bf16） \nflops = 2·S·5120·1024 = ${pf(2*B*Sq*2*C.HD*C.H)}（仅 4 层）`,
      {V:'compressor.py:303-309 ratio∈{1,2} · :317 has_gate · :344 state_dim=2·head_dim',S:'1550 compressor · :1576 源层判定'},
      '其余 36 层不建压缩器，直接复用 max(s≤i) 源层的 state（V attention.py:454-458）'),
    R('L','attn','Indexer 打分 → Top-512 组（8 个源层）','s = (W_s·x)·Ŵᵢ/√32 · 选 index_topk=512 条',
      `q̂ [B,${Q},1280]⊗W_ibᵀ[1280,4096]→ [B,${Q},32×128] · KV 源层另有 wk[128,512] 投影自己的键 →top-512→ idx`,
      `weight = wq_b 4096×1280 + weights_proj 32×5120（+ wk/k_norm 仅 4 个 KV 源层）= ${p(idxP(2))} / ${p(idxP(24))} \nflops = 可忽略（小 GEMM）`,
      {V:'attention.py:417-462（kv/index 源层 + 复用 max(s≤i)）',S:'1563 indexer · :1583 源层判定 · dsv4/v41_indexer/'},
      'index_topk 512（V4-Pro 是 1024）；层 24/28/32/36 只有打分头，键来自复用'),
    R('L','attn','Attention：滑窗 128 + 选中压缩条目 + attn_sink','A = softmax(QKᵀ/√512 + sink) · O = A·V',
      `Q [B,64,${Q},512]⊗K（state 的 kv_state 半段，512 维/条）→ scores →softmax→ ⊗V→ O [B,64,${Q},512]`,
      `flops ≈ 每层 4·B·Q·32768·(128 + min(S̄/ratio,512))：ratio2 层 ${pf(B*Sq*attOne(Sbar,4))} · ratio1 层 ${pf(B*Sq*attOne(Sbar,25))}（条目数已含 head_dim 于 32768=nh·head_dim；S̄：因果取 S/2、decode 取 S′）`,
      {V:'attention.py:417-462（复用规则）· sparse_mla.py · nvidia/flashmla.py',S:'1464 MQALayer · 1010 MqaAttentionBase'},
      '第 0、1 层不压缩：只有滑窗 128；attn_sink[64] fp32 每头一个可学习 sink'),
    R('L','proj','o_a 分组低秩 + o_b','o → 8 组 ×(4096→1024) → concat 8192 → ⊗W_obᵀ → y',
      `O [B,${Q},32768]⊗W_oaᵀ→ [B,${Q},8192]⊗W_obᵀ[8192,5120]→ y ${b(Q)}`,
      `weight = wo_a ${p(WOA)}（8 组）+ wo_b ${p(WOB)} \nflops = 2·S·(32768·1024 + 8192·5120) = ${pf(2*B*Sq*(QD*C.OL+C.OG*C.OL*C.H))}`,
      {V:'attention.py:491 DeepseekV4GroupedWoA · :505 wo_b',S:'1150 wo_a · 1181 wo_b'},
      'o_groups=8（V4-Pro 是 16）'),
    R('L','elem','mHC 注回 4 流（Sinkhorn×20）','x⁺ = post⊙x_sub + combᵀ·x · post = 2·sigmoid · comb = softmax→Sinkhorn(20)',
      `1 流 [B,${Q},5120] → 4 流 [B,${Q},20480]`,
      '逐元素 + 每 token 一次 24×24 Sinkhorn（行列交替归一 20 轮）',
      {V:'amd/mhc.py · nvidia/model.py（融合路径）',S:'deepseek_v4_mhc.py'},
      'comb 约束成近似双随机矩阵；<b>本模型没有 hc_head</b>（塔顶如何收回 4 流未定，见证据链「未知」）'),
    R('L','norm','ffn RMSNorm','y = x⁺₁·γ / √(mean(x²)+ε)',`${b(Q)} → 同 shape`,`γ ${C.H}（fp32）`,
      {S:'ffn_norm（deepseek_v4.py DecoderLayer）'},'逐元素，无 matmul'),
    R('L','lookup','Engram：n-gram 记忆表（仅第 1、14 层）','h = hash(t-n+1..t) 的 24 个行号 → gather → ⊗W_kv → 注入 4 条残差流',
      `[B,${Q}] →hash→ 24 行 id →gather([3.84 亿,256])→ [B,${Q},24×256=6144]⊗W_kvᵀ[6144,25600]→ 4 流×H`,
      `weight = 表 384,006,168×256（fp8，${pb(384006168*256)}）+ wkv 25600×6144 fp8 + q/k_weight[4,5120] \nflops = 2·S·6144·25600 = ${pf(2*B*Sq*6144*25600)}（仅 2 层；表是 gather）`,
      {V:'nvidia/model.py:399-406 Engram · :975 EngramLayout · common/engram.py',S:'3427-3435 Engram 层 · :4108 EngramHasher · layers/engram.py:2009-2027'},
      'max_ngram 4 × n_heads 8 → 每 token 24 行；表 196.6B 参数是查表不是 GEMM —— 这就是 "552B 不含表" 的口径来源'),
    R('L','moe','MoE 路由（sqrtsoftplus top-6）','s = √softplus(x·W_r) → top-6 → 归一 ×1.5（bias 与 bias_vl 各一份）',
      `x [B,${Q},5120]⊗W_rᵀ[5120,384]→ logits [B,${Q},384] →top-6→ w [B,${Q},6]`,
      `weight = gate 384×5120 bf16 = ${p(WR)} + bias + bias_vl \nflops = 可忽略（小 GEMM）`,
      {V:'nvidia/model.py（FusedMoE 装配）',S:'MoEGate / TopK（deepseek_v4.py）'},
      '与 V4-Pro 不同：<b>没有 hash-MoE</b>，40 层全是计算路由；routed_scaling_factor=1.5'),
    R('L','moe','routed experts gate/up（fp4）','g = x·W_gᵀ · u = x·W_uᵀ',
      `x⊗W_gᵀ[5120,2304]→ [B,${Q},2304] ×6`,
      `weight = 每专家 3×5120×2304 = ${p(EXP3)}（fp4 打包 ≈0.5 B/参数 + 每 32 参数一个 E8M0） \nflops = 2·S·6×2×5120×2304 = ${pf(2*B*Sq*2*C.AK*C.H*C.EI)}`,
      {V:'nvidia/model.py FusedMoE 装配 · amd/akr_experts.py',S:'FusedMoE（srt/layers）'},
      'expert_dtype=fp4：384 个专家里每 token 只读 6+1 份','gu'),
    R('L','elem','SiLU(clamp≤10) × clamp(±10)','h = SiLU(clamp(g,≤10)) ⊙ clamp(u,±10)',
      `[B,${Q},2304] ×6 · 逐元素`,
      '逐元素（swiglu_limit=10）',
      {S:'SiluAndMul / FusedMoE 内'},'clamped SwiGLU，同 V4-Pro','gu'),
    R('L','moe','down ×6 + shared + 路由加权求和','m = Σᵢ wᵢ·(hᵢ·W_dᵀ) + shared(x)（fp8）',
      `h [B,${Q},2304]×6⊗W_dᵀ[2304,5120]→ Σw→ m ${b(Q)}`,
      `weight = 每专家 down 5120×2304 = ${p(C.H*C.EI)} · shared 3×5120×2304 = ${p(C.SE*EXP3)}（fp8） \nflops = 2·S·(6+1)·5120×2304 = ${pf(2*B*Sq*(C.AK+C.SE)*C.H*C.EI)}`,
      {V:'nvidia/model.py FusedMoE',S:'FusedMoE'},
      '激活 6+1/384 ⇒ A18B：推导每 token 计算参数 16.79B（主干）/ 17.60B（含 MTP 草稿）'),
    R('L','norm','mHC(ffn)：塌缩 + 注回','pre 塌缩进 MoE，子层输出 post/comb 注回 4 流（Sinkhorn×20）',
      `4 流 [B,${Q},20480] → 1 流 ${b(Q)} → 4 流 [B,${Q},20480]`,
      `weight = 与 attn 侧同形 ${p((2+C.HC)*C.HC*C.HC*C.H)}`,
      {V:'amd/mhc.py',S:'deepseek_v4_mhc.py'},'每层两组 mHC（attn 前后 + ffn 前后）'),
    R('post','norm','final RMSNorm','y = x₄·γ / √(mean(x²)+ε)',`4 流 → ${b(Q)}（收回方式未知，无 hc_head 权重）`,
      `γ ${C.H}`,
      {S:'4003 Model 末端 norm'},'ckpt 无 hc_head_* 张量：4 流如何在塔顶收敛未在源码定到（见证据链「未知」）'),
    R('post','head','lm_head','logits = h·W_lmᵀ',`h [B,${Q},${C.H}]⊗W_lmᵀ[${C.H},${C.V}]→ logits [B,${Q},${C.V}]`,
      `weight = ${C.H}×${C.V} = ${p(C.H*C.V)} \nflops = 2·S·${C.H}·${C.V} = ${pf(2*B*Sq*C.H*C.V)}`,
      {V:'nvidia/model.py:1864 DeepseekV41LLMForCausalLM · :1906 ParallelLMHead',S:'4996 ForCausalLM · 5072 lm_head'},
      'DSpark 草稿（MTP×3：main_proj[5120,15360] + 128 专家 top-3 + markov_head[V,256] + confidence_head）不在主干解剖路径'),
    R('post','io','logits → 采样 / DSpark 草稿','p = softmax(logits/T) · 草稿塔给 5 token 块（dspark_block_size=5）',
      `logits [B,${Q},${C.V}]`,
      'softmax/top-p/top-k + 草稿打分',null,'vLLM nvidia/dspark.py；SGLang deepseek_v4_dspark.py'),
  ];},
  paramTable(){return `
<tr><td>Embedding + lm_head（bf16，untied）</td><td class="num">${p(2*C.V*C.H)}</td></tr>
<tr><td>每层 attention（MLA，64 头）</td><td class="num">${p(ap0)}</td></tr>
<tr><td>每层 mHC ×2 组（fp32）</td><td class="num">${p(2*HCPR)}</td></tr>
<tr><td>每层 MoE（384 路由+1 共享+gate/bias_vl）</td><td class="num">${p(fp(false))}</td></tr>
<tr><td>压缩器 ×4 源层 + Indexer ×8 层</td><td class="num">${p(C.KVS.reduce((s,i)=>s+compP(i),0)+C.IDXS.reduce((s,i)=>s+idxP(i),0))}</td></tr>
<tr><td>Engram ×2 层（表 ${p(ENG_TABLE)} + wkv/q/k）</td><td class="num">${p(C.ENG.reduce((s,i)=>s+ENGP(C.ENN[C.ENG.indexOf(i)]),0))}</td></tr>
<tr><td><b>文本主干（40 层 + embed/head，含 Engram 表）</b></td><td class="num"><b>${((2*C.V*C.H+C.H+layP(false))/1e9).toFixed(2)}B</b></td></tr>
<tr><td>　同上但<b>不含</b> Engram 查询表 → 对官方标称 552B</td><td class="num"><b>${((2*C.V*C.H+C.H+layP(false)-ENG_TABLE)/1e9).toFixed(2)}B</b>（误差 0.02%）</td></tr>
<tr><td>MTP/DSpark ×3 层（128 专家 top-3 + Markov 头）</td><td class="num">${p(C.MTP*mtpP+mainP+mkvP)}</td></tr>
<tr><td>vision 32 层 + aligner（多模态入口，另计）</td><td class="num">0.30B</td></tr>
<tr><td><b>文本侧全量参数（96,085 张量里除 vision/aligner）</b></td><td class="num"><b>${(TOT/1e9).toFixed(2)}B</b></td></tr>
<tr><td>激活参数（主干 top-6+1 · Engram 按 gather · 对账 derive actB_no_mtp）</td><td class="num">${p(LIN)}｜含 MTP 草稿 ${p(LIN+C.MTP*mtpPa)} ≈ 官方 A18B</td></tr>
<tr><td>ckpt 字节（fp8 32×32 + fp4 · 96,085 张量 · 120 类）</td><td class="num">${pb(510286023000)} · diff 0</td></tr>`;},
  kvTable(st){const v4p=38896;return `
<tr><td>KV 源层（4 个）压缩 state：ratio2 ×3 + ratio1 ×1</td><td class="num">${pb(kvSrc)}/token</td></tr>
<tr><td>Index 源层（8 个）index 键（128 维/条）</td><td class="num">${pb(kvIdx)}/token</td></tr>
<tr><td>其余 36 层：复用 max(s≤i) 源层</td><td class="num">0（不另存）</td></tr>
<tr><td>全模型（bf16 口径）</td><td class="num">${pb(KVT)}/token</td></tr>
<tr><td>官方 fp8 缓存口径</td><td class="num">${pb(KVT/2)}/token</td></tr>
<tr><td>S′=${st.SP} 时</td><td class="num">${pb(st.SP*KVT/2)}（fp8）</td></tr>
<tr><td>拉满 ctx=${C.CTX.toLocaleString('en-US')}</td><td class="num">${pb(C.CTX*KVT/2)}/条序列（fp8）</td></tr>
<tr><td>对照 DeepSeek-V4-Pro（每层自己存）</td><td class="num">${pb(v4p)}/token → ×${(v4p/KVT).toFixed(1)}</td></tr>`;}
 };
}

function qwen36Model(C){
 const NF=C.L/4, NL=C.L-NF;
 const Wq=C.H*2*C.NH*C.HD, Wk=C.H*C.NKV*C.HD, Wo=C.NH*C.HD*C.H;
 const CONVD=2*C.NKL*C.KDL+C.NVL*C.VDL, ZD=C.NVL*C.VDL;
 const Wqkv=C.H*CONVD, Wz=C.H*ZD, Wb=C.H*C.NVL, WC=C.K*CONVD, Wout=ZD*C.H;
 const ATTW=Wq+2*Wk+Wo, GDNP=Wqkv+Wz+2*Wb+WC+Wout;
 const FFC=C.moe? C.H*C.E+3*C.E*C.H*C.EI+3*C.H*C.SEI+C.H : 3*C.H*C.I;
 const FFA=C.moe? C.H*C.E+3*C.AK*C.H*C.EI+3*C.H*C.SEI+C.H : FFC;
 const LIN=C.V*C.H+NF*ATTW+NL*GDNP+C.L*FFA;
 const TOT=2*C.V*C.H+NF*(ATTW+2*C.HD)+NL*(GDNP+C.VDL+2*C.NVL)+C.L*FFC+C.H;
 const kvT=NF*2*C.NKV*C.HD*C.DT;
 const stL=C.NVL*C.KDL*C.VDL*C.DT+(C.K-1)*CONVD*C.DT, stTot=NL*stL;
 const F=(m,d)=>C.moe?m:d;
 const AT={embed:F('1317','1426'),rope:F('1262/1352','1371/1461'),normIn:F('962','1062'),
  q:F('863-868 chunk(q+gate)·q_norm','881-886 同'),k:F('869 k_norm(k_proj)','887'),v:F('870','888'),
  qkvz:F('616+619（592-593 定义）','632+635（608 定义）'),ba:F('622+623','638+639'),
  qknorm:F('868-873','886-891'),kv:F('876 cache.update','894'),attn:F('882','900'),
  o:F('896','914'),conv:F('626 调用 · 570 定义 · 317 kernel','642 · 586 · 333'),
  delta:F('654/682 recurrent/chunked','670/698'),gnorm:F('734','750'),out:F('737','753'),
  r1:F('983','1083'),normP:F('987','1087'),ffn:F('906-912',''),
  router:F('','985-991'),ge:F('','943/965'),ue:F('','943/965'),se:F('','965'),
  de:F('','967'),shared:F('','1005+1009'),r2:F('989','1092'),normF:F('1365','1474'),lm:F('1932','2155')};
 const AV={embed:'252',rope:'q35-V 161 / q3n 476',normIn:'q3n 601-606 fused',
  q:'q3n 339 qkv_proj · 484',k:'339 同一 GEMM',v:'339',
  qkvz:'qgv 909 定义 · 1535 调用',ba:'qgv 920 · 1536',
  qknorm:'q3n 436 fused_qk_rmsnorm_rope_gate（分步 470-476）',kv:'q3n 486 paged',attn:'q3n 486',
  o:'q3n 502',conv:'qgv 902',delta:'qgv 986 ChunkGatedDeltaRule（624 cuda）',
  gnorm:'qgv 967 RMSNormGated',out:'qgv 976',r1:'q3n 640 fused',normP:'q3n 640',
  ffn:'q35-V 60 复用 Qwen3MoeMLP',router:'q3n 139 · 252 renormalize',
  ge:'q3n 244-262 FusedMoE',ue:'同',se:'FusedMoE 内',de:'同',shared:'217/231',
  r2:'层边界 fused',normF:'q35-V 281',lm:'q35-V 353/439'};
 const AS={embed:'1866',rope:'1311 get_rope',normIn:'1169/1173 GemmaRMSNorm',
  q:'1324 qkv_proj',k:'1324',v:'1324',qkvz:'392 定义 · 931 调用',ba:'401 · 933',
  qknorm:'1403-1404（GemmaRMSNorm）',kv:'1346 RadixAttention',attn:'1346',
  o:'1336',conv:'381 · 475（RadixLinearAttention 内核）',delta:'475',gnorm:'layernorm_gated（26）',
  out:'503',r1:'boundary fused（71）',normP:'同',ffn:'1156/1370 Qwen2MoeMLP',
  router:'1140/1380 Qwen2MoeSparseMoeBlock',ge:'FusedMoE（88）',ue:'同',se:'内核内',de:'同',
  shared:'1140/1380 内含',r2:'boundary',normF:'模型末端',lm:'复用 Qwen3VL 类'};
 const f=(t,v,s)=>({T:t,V:v,S:s});
 return {
  name:C.moe?'Qwen3.6-35B-A3B':'Qwen3.6-27B', C, LIN, TOT, wBytes:LIN*C.DT,
  wLabel:C.moe?'读权重（只读激活 8+1 专家）':'读权重（每步，batch 共享）',
  kvTokTot:kvT, kvRead:st=>st.B*(st.SP*kvT+stTot),
  kvRow:`读 KV（${NF} 层 GQA）+ GDN state（${NL} 层·常数）`,
  attFlops:(B,Q,sq)=>NF*4*B*Q*sq*C.NH*C.HD,
  arch:{img:C.moe?'arch/qwen3-6-35b-a3b.webp':'arch/qwen3-6-27b.webp',
   note:`图源 Sebastian Raschka — LLM Architecture Gallery「Qwen3.6 ${C.moe?'35B-A3B':'27B'}」条目；图含多模态全栈，本页解剖文本塔。<a href="https://sebastianraschka.com/llm-architecture-gallery/models/qwen3-6-${C.moe?'35b-a3b':'27b'}/" target="_blank" rel="noopener">原条目</a>`,
   pipe:{img:C.moe?'arch/qwen36-35b-a3b-pipeline.png':'arch/qwen36-27b-pipeline.png',
    note:`自绘前向管线图 · 混合注意力双轨：每 4 层 3×Gated DeltaNet ∥ 1×带输出门 GQA（${C.moe?'16Q/2KV · MoE 256选8+共享专家':'24Q/4KV · dense FFN I=17408'}）×${C.L} 层 · 每盒装计算式/矩阵流（[B,S,·]⊗Wᵀ[乘序]）/weight/flops · 数字由官方 config 推导（InfoQ 方法）`}},
  REF:{T:{f:C.moe?'transformers:src/transformers/models/qwen3_5_moe/modeling_qwen3_5_moe.py'
                 :'transformers:src/transformers/models/qwen3_5/modeling_qwen3_5.py',sha:'fbdb715c 2026-12-05'},
       V:{f:'vllm:vllm/model_executor/models/qwen3_5.py（层复用 qwen3_next.py · GDN 在 layers/mamba/gdn/qwen_gdn_linear_attn.py）',sha:'fd197652 2026-12-06'},
       S:{f:'sglang:python/sglang/srt/models/qwen3_5.py',sha:'291fbfcc 2026-12-05'}},
  chips:C.moe?['H=2048',`layers=40（3:1：${NL} GDN+${NF} GQA）`,'heads=16×256 · 输出门',
   'KV heads=2（GQA 8:1）','GDN：16 key头×128 · 32 value头×128','experts=256 · 选 8+1 共享',
   'moe_inter=512（细粒度）','router：softmax→top8→重归一','partial RoPE 64/256 · θ=1e7',
   'vocab=248320','untied','RMSNorm 零中心化（γ+1）','QK-Norm 每头','MTP ×1','ctx=262144','多模态：vision 塔 27×1152（未解剖）']
  :['H=5120',`layers=64（3:1：${NL} GDN+${NF} GQA）`,'heads=24×256 · 输出门',
   'KV heads=4（GQA 6:1）','partial RoPE 64/256 · θ=1e7','GDN：16 key头×128 · 48 value头×128',
   '短 conv kernel=4','inter=17408（=3.4H）','vocab=248320','untied','RMSNorm 零中心化（γ+1）',
   'QK-Norm 每头','MTP ×1','ctx=262144','bf16','多模态：vision 塔 27×1152（未解剖）'],
  flownote:`注：文本塔每 4 层一组——3 层 GDN（Gated DeltaNet 线性注意力，decode 状态 O(1) 不随 S 增长）+ 1 层 full attention（GQA + 输出门 + QK-Norm，RoPE 只转 256 维里前 64）；注意力 FLOPs 只计 ${NF} 个 full 层，delta-rule 每 token 常数（~0.3%）不计入；RMSNorm 是零中心化 (1+γ)；q_proj 宽 2×（q‖gate）；vision 塔与 MTP 层不在解剖范围；路由/RMSNorm/残差 FLOPs 可忽略。`,
  bands:[
   {cls:'p',n:6,h:`输入 norm（零中心化）+ 注意力投影 · full-attn 层 q(含 gate)∥k∥v（q ${p(Wq)}）· GDN 层 qkvz∥ba（qkvz ${p(Wqkv+Wz)}）`},
   {cls:'a',n:6,h:`Attention 核心 · full-attn（${NF} 层）KV cache + QKᵀ→×V ⊙σ(gate) · GDN（${NL} 层）conv→delta state→GatedNorm`},
   {cls:'o',n:3,h:`输出投影 · full-attn o_proj ${p(Wo)} · GDN out_proj ${p(Wout)}（同为 ${ZD}→${C.H}）+ residual`},
   {cls:'f',n:C.moe?7:6,h:C.moe?`FFN/MoE 子层 · ${C.L} 层全 MoE：${C.E} 选 ${C.AK}+1 共享 · inter 仅 ${C.EI}（细粒度）· 每层激活 ${p(FFA)}`
     :`FFN 子层 · SwiGLU（gate∥up）· 每层 3×H×${C.I} = ${p(3*C.H*C.I)}`}],
  head:st=>`层 × ${C.L} · 每 4 层 = 3×GDN + 1×full attention（GQA · head_dim ${C.HD} · partial RoPE 64） · `+
    (C.moe?`全部 ${C.L} 层 MoE（${C.E} 选 ${C.AK}+1 共享） · `:'')+
    (st.mode==='prefill'?`S=${st.S}（因果平均 S̄=${st.S/2}）`:`查询长度 1，S′=${st.SP}`),
  rows(st){
  const pre=st.mode==='prefill', Q=pre?'S':'1', Sq=pre?st.S:1, Sbar=pre?st.S/2:st.SP;
  const B=st.B, b=q=>`[${B},${q},${C.H}]`;
  const R=(g,kind,nm,calc,shp,fl,rf,note,par)=>({g,kind,nm,calc,shp,fl,rf,note,par});
  return [
    R('pre','io','input_ids','',
      `int64 [B,${Q}]`,
      'tokenize 之后',null,'每行一条序列，取值 0..${C.V-1}（config.vocab_size）；无 matmul'),
    R('pre','lookup','Embedding 查表','eₜ = E[t]（按 token id 取第 t 行）',
      `[B,${Q}] →gather(E)→ e ${b(Q)}`,
      `weight = ${C.V}×${C.H} = ${p(C.V*C.H)}`,
      f(AT.embed,AV.embed,AS.embed),'untied：lm_head 独立；模型外层还有 vision 塔（27×1152，≈0.5B），不在解剖范围；gather 查表，无 GEMM/matmul'),
    R('pre','rope','RoPE cos/sin 预计算','θᵢ = 1e7^(−2i/64) · 只生成 64 维旋转角',
      `[B,${Q},64] ×2（cos,sin）`,
      'partial_rotary_factor=0.25',
      f(AT.rope,AV.rope,AS.rope),'只有 1/4 的 full_attention 层消费；GDN 层无显式位置（局部性来自 conv1d）；mrope [11,11,10] 供多模态位置 \nflops = 可忽略'),
    R('L','norm','input RMSNorm（零中心化）','y = x·(1+γ)/√(mean(x²)+ε)',`${b(Q)} → 同 shape`,
      `γ ${C.H} 个`,f(AT.normIn,AV.normIn,AS.normIn),'参数零中心化：乘的是 (1+γ)——vLLM/SGLang 直接用 GemmaRMSNorm；逐元素，无 matmul'),
    R('L','proj','q_proj（含输出门 · full-attn 层）','q‖gate = x·W_qᵀ',
      `x [B,${Q},${C.H}]⊗W_qᵀ[${C.H},${2*C.NH*C.HD}]→ q‖gate [B,${Q},${2*C.NH*C.HD}]（q ${C.NH*C.HD} ‖ gate ${C.NH*C.HD}）`,
      `weight = ${C.H}×${2*C.NH*C.HD} = ${p(Wq)} \nflops = 2·S·${C.H}·${2*C.NH*C.HD}×${NF} 层 = ${pf(2*B*Sq*Wq*NF)}`,
      f(AT.q,AV.q,AS.q),
      `宽 2×NH·HD：后一半是 gate，attention 之后 ×sigmoid 施加（gated attention）`,'fq'),
    R('L','proj','k_proj（full-attn 层）','k = x·W_kᵀ',`x [B,${Q},${C.H}]⊗W_kᵀ[${C.H},${C.NKV*C.HD}]→ k [B,${Q},${C.NKV*C.HD}]`,
      `weight = ${C.H}×${C.NKV*C.HD} = ${p(Wk)} \nflops = 2·S·${C.H}·${C.NKV*C.HD}×${NF} 层 = ${pf(2*B*Sq*Wk*NF)}`,
      f(AT.k,AV.k,AS.k),`GQA：${C.NH} Q 头共享 ${C.NKV} KV 头（${C.NH/C.NKV}:1）`,'fq'),
    R('L','proj','v_proj（full-attn 层）','v = x·W_vᵀ',`x [B,${Q},${C.H}]⊗W_vᵀ[${C.H},${C.NKV*C.HD}]→ v [B,${Q},${C.NKV*C.HD}]`,
      `weight = ${C.H}×${C.NKV*C.HD} = ${p(Wk)} \nflops = 2·S·${C.H}·${C.NKV*C.HD}×${NF} 层 = ${pf(2*B*Sq*Wk*NF)}`,f(AT.v,AV.v,AS.v),null,'fq'),
    R('L','proj','in_proj_qkvz（GDN 层）','q‖k‖v‖z = x·W_qkvzᵀ',
      `x [B,${Q},${C.H}]⊗W_qkvzᵀ[${C.H},${CONVD}]→ q‖k‖v`,
      `weight = ${C.H}×${CONVD+ZD} = ${p(Wqkv+Wz)} \nflops = 2·S·${C.H}·${CONVD+ZD}×${NL} 层 = ${pf(2*B*Sq*(Wqkv+Wz)*NL)}`,
      f(AT.qkvz,AV.qkvz,AS.qkvz),
      `q/k ${C.NKL}头×${C.KDL} · v/z ${C.NVL}头×${C.VDL}；transformers 分 2 个 Linear，框架融成一次 GEMM · ∥⊗W_zᵀ[${C.H},${ZD}]→ z`,'gd'),
    R('L','proj','in_proj_ba（GDN 层）','b‖a = x·W_baᵀ',`x [B,${Q},${C.H}]⊗W_baᵀ[${C.H},${2*C.NVL}]→ b‖a [B,${Q},${2*C.NVL}]`,
      `weight = ${C.H}×${2*C.NVL} = ${p(2*Wb)} \nflops = 可忽略（头数宽）`,f(AT.ba,AV.ba,AS.ba),
      'a→衰减 α=exp(−…)，b→写入门 β——delta rule 的两个控制信号，配 dt_bias/A_log 参数','gd'),
    R('L','norm','qk Norm + partial RoPE','q̂ = RMSNorm_q(q) → 前 64 维旋转；k̂ 同理',
      `[B,${C.NH},${Q},${C.HD}] / [B,${C.NKV},${Q},${C.HD}]`,
      'FLOPs 可忽略',f(AT.qknorm,AV.qknorm,AS.qknorm),'每头 RMSNorm（QK-Norm）：γ 各 ${C.HD} 个、按头共享——27B/35B 的 head_dim 256 都靠它稳住；逐元素，无 matmul；vLLM 把 norm+RoPE+gate 融成一个 kernel'),
    R('L','attn','KV cache 追加（full-attn 层）','cache[s] ← k, v',
      `→ 缓存 [B,${C.NKV},S′,${C.HD}]`,
      pre?'预填充：整段写入缓存':`decode：每步只追加 1 行（${2*C.NKV*C.HD*C.DT}B/层）`,
      f(AT.kv,AV.kv,AS.kv),
      `只有 ${NF}/${C.L} 层有 KV cache；其余层用 O(1) state（见下）`),
    R('L','attn','Attention：QKᵀ → softmax → ×V（full-attn 层）',
      'A = softmax(QKᵀ/√256 + causal_mask) · o = (A·V) ⊙ σ(gate)',
      `Q [B,${C.NH},${Q},${C.HD}]⊗K [B,${C.NKV},S′,${C.HD}]ᵀ→ scores [B,${C.NH},${Q},S′] →softmax→ A⊗V [S′,${C.HD}]→ O →concat [B,${Q},${C.NH*C.HD}]`,
      `flops = 4·B·${Q}·S̄·${C.NH*C.HD}×${NF} 层 = ${pf(4*B*Sq*Sbar*C.NH*C.HD*NF)}（S̄：因果预填充取 S/2，decode 取 S′）`,
      f(AT.attn,AV.attn,AS.attn),
      '输出门 ×sigmoid(gate) 在乘 V 之后——继承 Qwen3-Next 的 gated attention；GQA 共享'),
    R('L','attn','短卷积 short conv（GDN 层）','u = SiLU(conv1d(qkv)) · depthwise',
      `qkv [B,${CONVD},${Q}] →conv1d(C_w[${CONVD},1,${C.K}])→ 同形`,
      `weight = ${C.K}×${CONVD} = ${p(WC)} \nflops = 可忽略`,f(AT.conv,AV.conv,AS.conv),
      `decode 时 conv 窗口 state ${(C.K-1)*CONVD*C.DT/1024|0}KB·不随 S 增长 · 逐通道非 GEMM`),
    R('L','attn','Gated DeltaNet 递推（GDN 层）',
      'Sₜ = αₜ(I−βₜ·kₜᵀkₜ)·Sₜ₋₁ + βₜ·kₜᵀvₜ · oₜ = qₜ·Sₜ',
      `state [B,${C.NVL},${C.KDL},${C.VDL}]/层`,
      `每 token ≈4·${C.NVL}·${C.KDL}·${C.VDL}×${NL} 层 = ${pf(4*C.NVL*C.KDL*C.VDL*NL)}（常数，~0.3%）`,
      f(AT.delta,AV.delta,AS.delta),
      `这就是线性注意力：decode O(1)/步，prefill 按 chunk 并行；state ${C.NVL}×${C.KDL}×${C.VDL}×bf16 = ${pb(C.NVL*C.KDL*C.VDL*C.DT)}/层 · 每步 k_tᵀ[${C.KDL},1]⊗v_t[1,${C.VDL}]→ S_g 秩1更新 · 读出 q_t⊗S_g→ o_h ×${C.NVL}头 · O(1)/步 · 不随 S 增长`),
    R('L','norm','Gated RMSNorm(core, z)','h = RMSNorm(core) ⊙ SiLU(z)',
      `[B,${Q},${ZD}] → 同 shape`,`γ ${C.VDL}（按头共享）`,
      f(AT.gnorm,AV.gnorm,AS.gnorm),'z 来自 in_proj_qkvz——输出门在 delta rule 外面再套一层；逐元素，无 matmul'),
    R('L','proj','o_proj（full-attn 层）','o = a·W_oᵀ',`a [B,${Q},${C.NH*C.HD}]⊗W_oᵀ[${C.NH*C.HD},${C.H}]→ y ${b(Q)}`,
      `weight = ${C.NH*C.HD}×${C.H} = ${p(Wo)} \nflops = 2·S·${C.NH*C.HD}·${C.H}×${NF} 层 = ${pf(2*B*Sq*Wo*NF)}`,f(AT.o,AV.o,AS.o),null),
    R('L','proj','out_proj（GDN 层）','o = h·W_outᵀ',`h [B,${Q},${ZD}]⊗W_outᵀ[${ZD},${C.H}]→ y ${b(Q)}`,
      `weight = ${ZD}×${C.H} = ${p(Wout)} \nflops = 2·S·${ZD}·${C.H}×${NL} 层 = ${pf(2*B*Sq*Wout*NL)}`,f(AT.out,AV.out,AS.out),
      `与 o_proj 同宽（${ZD}→${C.H}）——两类层共用"输出投影"位置`),
    R('L','elem','residual add','x₂ = x + o',`${b(Q)} + ${b(Q)} → ${b(Q)}`,
      `逐元素 ${B*Sq*C.H} 次加法`,f(AT.r1,AV.r1,AS.r1),'逐元素加法'),
    R('L','norm','post-attention RMSNorm','y = x₂·(1+γ)/rms',`${b(Q)} → 同 shape`,`γ ${C.H}`,
      f(AT.normP,AV.normP,AS.normP),'逐元素，无 matmul'),
    ...(C.moe?[
    R('L','moe','MoE 路由（softmax→top-8→重归一化）','s = x·W_rᵀ → softmax → top-8 → w/Σw',
      `x₁ [B,${Q},${C.H}]⊗W_rᵀ[${C.H},${C.E}]→ logits [B,${Q},${C.E}] →softmax→top8→ w [B,${Q},${C.AK}]`,
      `weight = ${C.H}×${C.E} = ${p(C.H*C.E)}/层 \nflops = 可忽略（不是大 matmul）`,
      f(AT.router,AV.router,AS.router),
      '无辅助损失校正 bias、不做组 top-k——top-8 权重直接重归一化，比 DeepSeek 路由简单'),
    R('L','moe','gate_proj（每激活专家）','g = x₂·W_gᵀ',`x₂ [B,${Q},${C.H}]⊗W_gᵀ[${C.H},${C.EI}]→ g_e [B,${Q},${C.EI}] ×${C.AK}（+共享 ×1）`,
      `weight = ${C.E}×${C.H}×${C.EI} = ${p(C.E*C.H*C.EI)}（仅 gate） \nflops = 2·S·(${C.AK}×${C.H}×${C.EI}+3×${C.H}×${C.SEI})×${C.L} 层 = ${pf(2*B*Sq*(C.AK*C.H*C.EI+3*C.H*C.SEI)*C.L)}`,
      f(AT.ge,AV.ge,AS.ge),`专家中间维只有 ${C.EI}=H/4——细粒度小专家；另加 1 个共享专家（inter ${C.SEI}）`,'gu'),
    R('L','moe','up_proj（每激活专家）','u = x₂·W_uᵀ',`x₂ [B,${Q},${C.H}]∥⊗W_uᵀ[${C.H},${C.EI}]→ u_e [B,${Q},${C.EI}] ×${C.AK}（+共享）`,
      `weight = 与 gate 等大 = ${p(C.E*C.H*C.EI)} \nflops = 同 gate`,f(AT.ue,AV.ue,AS.ue),
      '与 gate 同一输入并行；9 路 = 8 路由 + 1 共享','gu'),
    R('L','elem','SiLU(gate) × up ×9','h = SiLU(g) ⊙ u',`[B,${Q},${C.EI}] ×2 ×${C.AK+1}`,
      `逐元素`,f(AT.se,AV.se,AS.se),null),
    R('L','moe','down×8·路由加权 + 共享×σ(gate)','m = Σ wᵢ·(hᵢ·W_dᵀ) + σ(x·W_s)·shared(x)',
      `h_e [B,${Q},${C.EI}]×${C.AK+1}⊗W_dᵀ[${C.EI},${C.H}]→ Σw→ m ${b(Q)}`,
      `weight = down ${p(C.E*C.H*C.EI)} + 共享 ${p(3*C.H*C.SEI)} \nflops = 2·S·(${C.AK}×${C.H}×${C.EI}+3×${C.H}×${C.SEI})×${C.L} 层 = ${pf(2*B*Sq*(C.AK*C.H*C.EI+3*C.H*C.SEI)*C.L)}`,
      f(AT.de,AV.de,AS.de),
      `读 ${C.AK+1}/${C.E+1} 专家是 A3B 的来源；共享专家输出过 H→1 的 Linear 再 σ 门控`),
    ]:[
    R('L','proj','gate_proj','g = x₂·W_gateᵀ',`x₂ [B,${Q},${C.H}]⊗W_gateᵀ[${C.H},${C.I}]→ g [B,${Q},${C.I}]`,
      `weight = ${C.H}×${C.I} = ${p(C.H*C.I)} \nflops = ${pf(2*B*Sq*C.H*C.I*C.L)}`,
      f(AT.ffn,AV.ffn,AS.ffn),`SwiGLU 中间维 ${C.I} = 3.4H`,'gu'),
    R('L','proj','up_proj','u = x₂·W_upᵀ',`x₂ [B,${Q},${C.H}]∥⊗W_upᵀ[${C.H},${C.I}]→ u [B,${Q},${C.I}]`,
      `weight = ${C.H}×${C.I} = ${p(C.H*C.I)} \nflops = 2·S·${C.H}·${C.I}×${C.L} 层 = ${pf(2*B*Sq*C.H*C.I*C.L)}`,f(AT.ffn,AV.ffn,AS.ffn),
      '与 gate 同一输入并行，下一步才相乘','gu'),
    R('L','elem','SiLU(gate) × up','h = SiLU(g) ⊙ u · SiLU(z) = z·σ(z)',`[B,${Q},${C.I}] ×2 → [B,${Q},${C.I}]`,
      `逐元素 ${B*Sq*C.I} 次`,f(AT.ffn,AV.ffn,AS.ffn),'逐元素，无 matmul'),
    R('L','proj','down_proj','m = h·W_downᵀ',`h [B,${Q},${C.I}]⊗W_downᵀ[${C.I},${C.H}]→ m ${b(Q)}`,
      `weight = ${C.H}×${C.I} = ${p(C.H*C.I)} \nflops = 2·S·${C.H}·${C.I}×${C.L} 层 = ${pf(2*B*Sq*C.H*C.I*C.L)}`,f(AT.ffn,AV.ffn,AS.ffn),null),
    ]),
    R('L','elem','residual add','x₃ = x₂ + m',`${b(Q)} + ${b(Q)} → ${b(Q)}`,
      '逐元素',f(AT.r2,AV.r2,AS.r2),'逐元素加法'),
    R('post','norm','final RMSNorm','y = x₃·(1+γ)/rms',`${b(Q)} → 同 shape`,`γ ${C.H}`,
      f(AT.normF,AV.normF,AS.normF),'逐元素，无 matmul'),
    R('post','head','lm_head','logits = x₃·W_lmᵀ',`x₃ [B,${Q},${C.H}]⊗W_lmᵀ[${C.H},${C.V}]→ logits [B,${Q},${C.V}]`,
      `weight = ${C.H}×${C.V} = ${p(C.H*C.V)} \nflops = 2·S·${C.H}·${C.V} = ${pf(2*B*Sq*C.H*C.V)}`,
      f(AT.lm,AV.lm,AS.lm),
      '官方 MTP 模块（mtp_num_hidden_layers=1）自带一层 + 头，推理解剖不计'),
    R('post','io','logits → 采样','p = softmax(logits/T) · top-k/top-p 重采样',
      `logits [B,${Q},${C.V}]`,
      'softmax/top-p/top-k',null,'MTP 头可做投机解码；transformers: GenerationMixin，vLLM/SGLang: sampler 在调度层；matmul 之外'),
  ];},
  paramTable(){return `
<tr><td>Embedding V×H</td><td class="num">${p(C.V*C.H)}</td></tr>
<tr><td>每 full-attn 层 q(含 gate)+k+v+o</td><td class="num">${p(ATTW)}</td></tr>
<tr><td>× ${NF} full-attn 层</td><td class="num">${p(NF*ATTW)}</td></tr>
<tr><td>每 GDN 层 qkvz+ba+conv+out</td><td class="num">${p(GDNP)}</td></tr>
<tr><td>× ${NL} GDN 层</td><td class="num">${p(NL*GDNP)}</td></tr>
${C.moe?`<tr><td>每层 MoE：256 专家+1 共享+路由</td><td class="num">${p(FFC)}</td></tr>
<tr><td>× ${C.L} 层（全 MoE）</td><td class="num">${p(C.L*FFC)}</td></tr>`
:`<tr><td>每层 FFN 3×H×${C.I} × ${C.L} 层</td><td class="num">${p(C.L*FFC)}</td></tr>`}
<tr><td>lm_head H×V + norm γ</td><td class="num">${p(C.H*C.V+C.H)}</td></tr>
<tr><td><b>总参数（文本塔；对模型卡 ${C.moe?'35.0B':'27.0B'}，vision≈0.5B/MTP 不计）</b></td><td class="num"><b>${(TOT/1e9).toFixed(2)}B</b></td></tr>
${C.moe?`<tr><td>激活参数（含 embed/lm；官方标 A3B）</td><td class="num">${p(LIN+C.H*C.V)}</td></tr>`:''}
<tr><td>权重显存（bf16）</td><td class="num">${pb(TOT*C.DT)}</td></tr>`;},
  kvTable(st){return `
<tr><td>full-attn 层每 token 2·${C.NKV}KV·${C.HD}·bf16</td><td class="num">${pb(2*C.NKV*C.HD*C.DT)}</td></tr>
<tr><td>× ${NF} full-attn 层</td><td class="num">${pb(kvT)}/token</td></tr>
<tr><td>S′=${st.SP} 时</td><td class="num">${pb(st.SP*kvT)}</td></tr>
<tr><td>拉满 ctx=${C.CTX}</td><td class="num">${pb(C.CTX*kvT)}/条序列</td></tr>
<tr><td>GDN 层 state ${C.NVL}×${C.KDL}×${C.VDL}·bf16</td><td class="num">${pb(C.NVL*C.KDL*C.VDL*C.DT)}/层</td></tr>
<tr><td>× ${NL} 层 + conv 窗 · 常数</td><td class="num">${pb(stTot)}/条序列（不随 S′ 涨）</td></tr>
<tr><td>对照：若 3:1 全换成 full GQA</td><td class="num">${pb(C.L*2*C.NKV*C.HD*C.DT)}/token（×${C.L/NF}）</td></tr>`;}
 };
}

function qwen4Model(C){
 const NF=C.L/4, NL=C.L-NF;
 const HX=C.H*C.HCN;
 const Wq=C.H*2*C.NH*C.HD, Wk=C.H*C.NKV*C.HD, Wo=C.NH*C.HD*C.H;
 const ATTW=Wq+2*Wk+Wo, IDXW=C.H*(C.IHN+C.IHK)*C.IHD;
 const CONVD=2*C.NKL*C.KDL+C.NVL*C.VDL, ZD=C.NVL*C.VDL;
 const Wqkv=C.H*CONVD, Wz=C.H*ZD, Wb=C.H*C.NVL, WC=C.K*CONVD, Wout=ZD*C.H;
 const GDNP=Wqkv+Wz+2*Wb+WC+Wout;
 const FFC=C.H*C.E+3*C.E*C.H*C.EI+3*C.H*C.SEI+C.H;
 const FFA=C.H*C.E+3*C.AK*C.H*C.EI+3*C.H*C.SEI+C.H;
 const HCG=2*C.HCL*HX+HX+C.HCN*HX, HCM=2*C.HCL*HX+HX;
 const PLEw=HX*C.H+C.H*C.H+3*HX+C.PCK*HX, NGRAM=C.NGROWS*C.NGHED;
 const LIN=C.V*C.H+NF*(ATTW+IDXW)+NL*GDNP+C.L*(FFA+2*HCG)+HCM+PLEw;
 const TOT=2*C.V*C.H+NF*(ATTW+2*C.HD+IDXW+2*C.IHD)+NL*(GDNP+C.VDL+2*C.NVL)
          +C.L*(FFC+2*HCG)+HCM+PLEw+NGRAM;
 const kvT=NF*2*C.NKV*C.HD*C.DT, grpT=NF*C.IHD*C.DT/C.GR;
 const stL=C.NVL*C.KDL*C.VDL*C.DT+(C.K-1)*CONVD*C.DT, stTot=NL*stL;
 const f=(t,v,s)=>({T:t,V:v,S:s});
 const A=C.anchors;
 return {
  name:C.name, C, LIN, TOT, wBytes:LIN*C.DT,
  wLabel:`读权重（只读激活 ${C.AK}+1 专家；PLE 表按查表只读 ${C.NGH} 行）`,
  kvTokTot:kvT, kvRead:st=>st.B*(st.SP*(kvT+grpT)+stTot),
  kvRow:`读 KV（${NF} 层 QSA·选中窗 ≤${C.BUD} tok）+ 压缩组缓存 + GDN state（${NL} 层·常数）`,
  attFlops:(B,Q,sq)=>NF*(4*B*Q*Math.min(sq,C.BUD)*C.NH*C.HD+2*B*Q*(sq/C.GR)*C.IHN*C.IHD),
  arch:{img:C.archImg,
   note:`图源 Sebastian Raschka — LLM Architecture Gallery「${C.name}」条目（每日抓取）；图含多模态全栈，本页解剖文本塔。<a href="https://sebastianraschka.com/llm-architecture-gallery/" target="_blank" rel="noopener">图库</a> · 本页证据链：<a href="https://github.com/glorysdj/hangshi/blob/main/categories/text-gen/models/qwen/${C.slug}/source_evidence.md" target="_blank" rel="noopener">source_evidence.md</a>`,
   pipe:{img:C.pipeImg,
    note:`自绘前向管线图 · QSA/GDN 双轨（${NF}/${C.L} ∥ ${NL}/${C.L}）+ 4 流 Hyper-Connections + PLE 旁路（仅第 2 层）+ MoE ${C.AK}+1 扇出 · 每个模块盒内：计算式 · 矩阵流（输入 shape ⊗ 权重 → 中间 shape → 输出 shape · FLOPs=2·M·N·K）· 权重 shape/参数 · 右侧实测证据栏 + 每 token 速览（字节对账 diff 0）。<a href="https://github.com/glorysdj/hangshi/blob/main/assets/${C.slug}-pipeline.excalidraw" target="_blank" rel="noopener">excalidraw 源（可编辑）</a>`}},
  REF:C.ref,
  chips:[`H=${C.H}`,`layers=${C.L}（3:1：${NL} GDN+${NF} QSA full）`,
   `Hyper-Connections：4 流残差（4H=${HX}）`,`HC 低秩 ${C.HCL} · 每层两组`,
   `QSA：indexer ${C.IHN}头×${C.IHD} · ${C.GR}-token 组`,`稀疏注意力预算 ${C.BUD} tok = Top-${C.BUD/C.GR} 组`,
   `heads=${C.NH}×${C.HD} · 输出门`,`KV heads=${C.NKV}（GQA ${C.NH/C.NKV}:1）`,
   `GDN：${C.NKL} key头×${C.KDL} · ${C.NVL} value头×${C.VDL}`,`experts=${C.E} · 选 ${C.AK}+1 共享`,`moe_inter=${C.EI}`,
   `PLE 仅第 2 层：${C.NGH} 头素数哈希表 = ${p(NGRAM)}`,'MTP ×1（ckpt 有，未解剖）',
   `ctx=${C.CTX}（${C.ctxH}）`,`vocab=${C.V}`,'untied',`partial RoPE ${C.HD/4}/256 · θ=1e7`,
   C.visLbl,C.ckptLbl],
  flownote:`注：残差不是 1 条而是 4 条流（hc_count=4），子层前后各一组 Hyper-Connections，塔顶 mixer 收回单流；full-attn 层走 QSA——indexer 把 KV 按 4-token 组压缩打分（relu(q·k) 4 头求和/√128），完整组选 Top-${C.BUD/C.GR}（=预算 ${C.BUD} tok）再展开回物理索引，注意力 FLOPs 按 min(S̄,2048) 封顶；PLE 仅第 2 层（1-based），ngram 素数哈希表 ${p(NGRAM)} 是"参数巨大但每 token 只读 ${C.NGH}×${C.NGHED}"的查表；无独立 input/post norm（hc_norm 代替）；GDN 状态 O(1) 不随 S 增长；MTP 与 vision 塔在 ckpt 里但不在解剖范围；路由/RMSNorm/逐元素 FLOPs 可忽略。`,
  bands:[
   {cls:'p',n:7,h:`4 流混合 + 注意力投影 · HC attn 组（down∥up 低秩门）· full-attn 层 q(含 gate)∥k∥v + indexer 投影 · GDN 层 qkvz∥ba`},
   {cls:'a',n:8,h:`Attention 核心 · QSA 三步：组打分 → Top-${C.BUD/C.GR} 组 → 稀疏 attention（≤${C.BUD} KV）· GDN（${NL} 层）conv→delta state→GatedNorm`},
   {cls:'o',n:3,h:`输出投影 + 注回 · o_proj ${p(Wo)} ∥ out_proj ${p(Wout)} · 子层输出 ×2σ(inject) 注回 4 流`},
   {cls:'f',n:7,h:`HC(mlp) 组 + FFN/MoE · ${C.L} 层全 MoE：${C.E} 选 ${C.AK}+1 共享 · 每层激活 ${p(FFA)} · 注回 4 流`}],
  head:st=>`层 × ${C.L} · 每 4 层 = 3×GDN + 1×QSA full attention（head_dim ${C.HD} · partial RoPE ${C.HD/4}） · 残差 4 流 · `+
    `全部 ${C.L} 层 MoE（${C.E} 选 ${C.AK}+1 共享） · `+
    (st.mode==='prefill'?`S=${st.S}（因果平均 S̄=${st.S/2}）`:`查询长度 1，S′=${st.SP}`),
  rows(st){
  const pre=st.mode==='prefill', Q=pre?'S':'1', Sq=pre?st.S:1, Sbar=pre?st.S/2:st.SP;
  const B=st.B, b=q=>`[${B},${q},${C.H}]`, b4=q=>`[${B},${q},${HX}]`;
  const R=(g,kind,nm,calc,shp,fl,rf,note,par)=>({g,kind,nm,calc,shp,fl,rf,note,par});
  return [
    R('pre','io','input_ids','',
      `int64 [B,${Q}]`,
      'tokenize 之后',null,'每行一条序列，取值 0..${C.V-1}（config.vocab_size）；无 matmul'),
    R('pre','lookup','Embedding 查表 + 展开 4 流','eₜ = E[t] · x₄ = eₜ.repeat(×4)',
      `ids[B,${Q}] →gather(E)→ e [B,S,${C.H}] →repeat×4→ x₄ [B,S,${HX}]`,
      `weight = ${C.V}×${C.H} = ${p(C.V*C.H)}`,
      f(A.embed,'494/529 VocabParallelEmbedding','2278 Qwen4ExpModel'),'残差从第一层起就是 4×H=${HX} 宽的 4 条流——不是普通残差；vision 塔 ${C.visB} 与 MTP ${C.mtpB} 在 ckpt，不解剖；无 GEMM；gather 查表 + 复制'),
    R('pre','lookup','PLE · hashed n-gram 注入（仅第 2 层）','emb=ngram[id] → gate=sign-preserved√|k·q|/√H → σ(gate)·v + 扩张depthwise conv',
      `id →hash→ ${C.NGH} 表取行 G[B,S,${C.PED}] →⊗W_pkᵀ[${C.H},${HX}]‖W_vkᵀ[${C.H},${C.H}]→ K_p [B,S,${HX}]‖V_p [B,S,${C.H}] →σgate⊙→conv→ x₄ [B,S,${HX}]`,
      `weight = W_pk ${C.H}×${HX}+W_vk ${C.H}×${C.H}+conv = ${p(PLEw)} + ngram 表 ${p(NGRAM)}（${C.NGROWS}×${C.NGHED}）· 每 token 只读 ${C.NGH} 行=${C.NGH*C.NGHED*2/1024}KB`,
      f(A.ple,'289 Qwen4ExpPLELayer · common/ngram_embedding','1185 PLELayer · 631 NGram · 976 pinned host 表'),
      `ple_layer_ids=[2] 是 1-based → ckpt layers.1；每头词表 = ≥${C.ngb} 的连续素数（${C.NGH} 个），哈希=splitmix64 乘子 XOR 取模；注入全部 4 流`),
    R('pre','rope','RoPE cos/sin 预计算','θᵢ = 1e7^(−2i/64) · 只生成 64 维旋转角',
      `[B,S,64] ×2（cos,sin）`,
      'partial_rotary_factor=0.25',
      f(A.rope,null,'2278 同模型'),'只有 ${NF}/${C.L} 个 QSA full 层消费；GDN 层局部性来自 conv1d；M-RoPE interleaved [11,11,10] 供多模态 \nflops = 可忽略'),
    R('L','proj','Hyper-Connections attn 组（4 流→1 流）','y = mean₄ σ(up(silu(down(RMSNorm₄(x₄))/4))·x₄)',
      `x₄ [B,S,${HX}]⊗W_downᵀ[${HX},${C.HCL}]→ g[B,S,${C.HCL}]⊗W_upᵀ[${C.HCL},${HX}]→ G →Σσ→ x₁ [B,S,${C.H}]`,
      `weight = ${p(HCG)}/组（hc_norm ${HX}·down ${C.HCL}×${HX}·up·inject ${C.HCN}×${HX}） \nflops = 2·S·2·${C.HCL}·${HX} = ${pf(2*B*Sq*2*C.HCL*HX)}`,
      f(A.hc1,'359 attn_hyper_connection · common/hyperconnection','2054/2002 层内'),
      'hc_norm 是按 H 分组的 4 流 RMSNorm——层里没有独立 input norm，down∥up 低秩 256 生成每流混合门'),
    R('L','proj','q_proj（含输出门 · QSA 层）','q‖gate = x·W_qᵀ',
      `x₁ [B,S,${C.H}]⊗W_qᵀ[${C.H},${2*C.NH*C.HD}]→ q‖gate [B,S,${2*C.NH*C.HD}]（各 ${C.NH*C.HD}）`,
      `weight = ${C.H}×${2*C.NH*C.HD} = ${p(Wq)} \nflops = 2·S·${C.H}·${2*C.NH*C.HD}×${NF} 层 = ${pf(2*B*Sq*Wq*NF)}`,
      f(A.attQ,'329 Qwen4ExpQSAAttention 内','2054 层内'),
      `宽 2×NH·HD：后一半是 gate，×sigmoid 施加在 ×V 之后`,'fq'),
    R('L','proj','k_proj（QSA 层）','k = x·W_kᵀ',`x₁ [B,S,${C.H}]⊗W_kᵀ[${C.H},${C.NKV*C.HD}]→ k [B,S,${C.NKV*C.HD}]`,
      `weight = ${C.H}×${C.NKV*C.HD} = ${p(Wk)} \nflops = 2·S·${C.H}·${C.NKV*C.HD}×${NF} 层 = ${pf(2*B*Sq*Wk*NF)}`,
      f(A.attKV,'329 Qwen4ExpQSAAttention 内','2054 层内'),
      `GQA：${C.NH} Q 头共享 ${C.NKV} KV 头（${C.NH/C.NKV}:1）`,'fq'),
    R('L','proj','v_proj（QSA 层）','v = x·W_vᵀ',`x₁ [B,S,${C.H}]⊗W_vᵀ[${C.H},${C.NKV*C.HD}]→ v [B,S,${C.NKV*C.HD}]`,
      `weight = ${C.H}×${C.NKV*C.HD} = ${p(Wk)} \nflops = 2·S·${C.H}·${C.NKV*C.HD}×${NF} 层 = ${pf(2*B*Sq*Wk*NF)}`,
      f(A.attKV,'329 Qwen4ExpQSAAttention 内','2054 层内'),null,'fq'),
    R('L','proj','index_qk_proj（QSA indexer · QSA 层）','q_idx‖k_idx = x·Wᵀ（${C.IHN} 查询头 + ${C.IHK} key 头 × ${C.IHD} 维）',
      `x₁ [B,S,${C.H}]⊗W_ixᵀ[${C.H},${(C.IHN+C.IHK)*C.IHD}]→ q_idx‖k_idx（${C.IHN}q‖${C.IHK}k 各 ${C.IHD}）`,
      `weight = ${C.H}×${(C.IHN+C.IHK)*C.IHD} = ${p(IDXW)} + q/k layernorm ${2*C.IHD} \nflops = 2·S·${C.H}·${(C.IHN+C.IHK)*C.IHD}×${NF} 层 = ${pf(2*B*Sq*IDXW*NF)}`,
      f(A.idx,'common/qsa_indexer.py · 818 融合 index_qk_proj','2054 层内 · indexer'),
      'indexer 是"便宜的注意力"：${C.IHN}×${C.IHD} 打分头（总宽 ${C.IHN*C.IHD} vs 主 q ${C.NH*C.HD}），先粗筛再让主注意力只读选中 KV'),
    R('L','proj','in_proj_qkvz（GDN 层）','q‖k‖v‖z = x·W_qkvzᵀ',
      `x₁ [B,S,${C.H}]⊗W_qkvzᵀ[${C.H},${CONVD}]→ q‖k‖v`,
      `weight = ${C.H}×${CONVD+ZD} = ${p(Wqkv+Wz)} \nflops = 2·S·${C.H}·${CONVD+ZD}×${NL} 层 = ${pf(2*B*Sq*(Wqkv+Wz)*NL)}`,
      f(A.gdn,'307 QwenGatedDeltaNetAttention（layers/mamba/gdn）','2002 LinearDecoderLayer'),
      `q/k ${C.NKL}头×${C.KDL} · v/z ${C.NVL}头×${C.VDL}；checkpoint 分 in_proj_qkv/z 两个 Linear · ∥W_zᵀ[${C.H},${ZD}]→ z`,'gd'),
    R('L','proj','in_proj_ba（GDN 层）','b‖a = x·W_baᵀ',`x₁ [B,S,${C.H}]⊗W_baᵀ[${C.H},${2*C.NVL}]→ b‖a [B,S,${2*C.NVL}]`,
      `weight = ${C.H}×${2*C.NVL} = ${p(2*Wb)} \nflops = 可忽略（头数宽）`,
      f(A.gdn,'307 同一 GDN kernel','2002 层内'),
      'a→衰减 α，b→写入门 β——delta rule 两个控制信号，配 dt_bias/A_log','gd'),
    R('L','norm','qk Norm + partial RoPE','q̂ = RMSNorm_q(q) → 前 64 维旋转；k̂ 同理',
      `[B,${C.NH},${Q},${C.HD}] / [B,${C.NKV},${Q},${C.HD}]`,
      'γ 各 256 \nflops = 可忽略',
      f(A.attNorm,null,'2054 层内'),'每头 RMSNorm（QK-Norm）稳住 head_dim 256；逐元素，无 matmul；框架融 norm+RoPE+gate kernel'),
    R('L','attn','KV cache 追加（QSA 层）','cache[s] ← k, v',
      `→ 缓存 [B,${C.NKV},S′,${C.HD}]`,
      pre?'预填充：整段写入缓存':`decode：每步追加 1 行（${2*C.NKV*C.HD*C.DT}B/层）`,
      f(A.attCache,null,'2054 RadixAttention'),
      `缓存仍全量写——QSA 省的是读端：注意力只读选中 ≤${C.BUD} 个 KV；另有 ${C.GR}-token 压缩组缓存（${C.IHD} 维/组）`),
    R('L','attn','QSA① 组压缩 + 打分（QSA 层）','score = relu(q_idx·k̂_idx)·sum(${C.IHN} 头)/√${C.IHD} · k 按 ${C.GR}-token 组 mean-pool（组起点 RoPE）',
      `q_idx[B,S,${C.IHN}×${C.IHD}]⊗K_gᵀ[${C.IHD},S̄/${C.GR}]→ score [B,S,S̄/${C.GR}]（${C.IHN} 头求和）`,
      `flops = 2·B·${Q}·(S̄/${C.GR})·${C.IHN*C.IHD}×${NF} 层 = ${pf(2*B*Sq*(Sbar/C.GR)*C.IHN*C.IHD*NF)}`,
      f(A.idx1,'common/qsa_indexer.py 组打分','indexer 内核'),
      '只有完整组可见（因果）；尾部不满 4 个 token 不打分、直接进选中集（不占预算）'),
    R('L','attn','QSA② 选择 Top-${C.BUD/C.GR} 组（QSA 层）','group_budget = ${C.BUD}/${C.GR} = ${C.BUD/C.GR} 组 → 每组展开 ${C.GR} 个 token 物理 KV 索引',
      `score[B,S,S̄/${C.GR}] →topk→ sel →展开 [B,S,${C.BUD}]`,
      'sort/top-k/select \nflops = 可忽略',
      f(A.idx2,`266 预算=${C.BUD}/${C.GR}=${C.BUD/C.GR} · qsa_indexer`,'indexer 内核'),
      `config.indexer_budget=${C.BUD} 以 token 计，选择以组计——"Top-${C.BUD/C.GR} Groups × ${C.GR}"就是它 · 无 matmul（searchsorted→cache 槽位）`),
    R('L','attn','QSA③ 稀疏 Attention：QKᵀ→softmax→×V',
      'A = softmax(QKᵀ/√256 + top-k mask) · o = (A·V) ⊙ σ(gate)',
      `Q[B,${C.NH},${Q},${C.HD}]⊗K_selᵀ[${C.HD},≤${C.BUD}]→ scores →softmax→ A[B,${C.NH},${Q},≤${C.BUD}]⊗V_sel[≤${C.BUD},${C.HD}]→ o →concat [B,S,${C.NH*C.HD}]`,
      `flops = 4·B·${Q}·min(S̄,${C.BUD})·${C.NH*C.HD}×${NF} 层 = ${pf(4*B*Sq*Math.min(Sbar,C.BUD)*C.NH*C.HD*NF)}（S̄>${C.BUD} 时封顶——稀疏注意力的收益点）`,
      f(A.attMask,'329 Qwen4ExpQSAAttention','2054 层内'),
      `对照稠密 GQA（S̄ 不封顶）同位置 f 会到 ${pf(4*B*Sq*Sbar*C.NH*C.HD*NF)}`),
    R('L','attn','短卷积 short conv（GDN 层）','u = SiLU(conv1d(qkv)) · depthwise',
      `qkv[B,S,${CONVD}] →conv1d(C_w[${CONVD},1,${C.K}])→ 同形`,
      `weight = ${C.K}×${CONVD} = ${p(WC)} \nflops = 可忽略`,
      f(A.conv,'307 GDN kernel 内','2002 层内核'),
      `decode conv 窗 ${(C.K-1)*CONVD*C.DT/1024|0}KB·不随 S 增长 · 逐通道非 GEMM`),
    R('L','attn','Gated DeltaNet 递推（GDN 层）',
      'Sₜ = αₜ(I−βₜ·kₜᵀkₜ)·Sₜ₋₁ + βₜ·kₜᵀvₜ · oₜ = qₜ·Sₜ',
      `每步 k_tᵀ[${C.KDL},1]⊗v_t[1,${C.VDL}]→ S_g[B,${C.NVL},${C.KDL},${C.VDL}] 秩1更新`,
      `flops = 每 token ≈4·${C.NVL}·${C.KDL}·${C.VDL}×${NL} 层 = ${pf(4*C.NVL*C.KDL*C.VDL*NL)}（常数，~0.3%）`,
      f(A.delta,'307 复用 Qwen3.5 GDN kernel','2002 层内核'),
      `线性注意力：decode O(1)/步；state ${C.NVL}×${C.KDL}×${C.VDL}×bf16 = ${pb(C.NVL*C.KDL*C.VDL*C.DT)}/层 · 读出 每头 q_t[S,${C.KDL}]⊗S_g[${C.KDL},${C.VDL}]→ o_h[S,${C.VDL}] ×${C.NVL}头 · O(1)/步`),
    R('L','norm','Gated RMSNorm(core, z)','h = RMSNorm(core) ⊙ SiLU(z)',
      `core[B,S,${ZD}]⊙SiLU(z[B,S,${ZD}])→ h[B,S,${ZD}]`,`γ ${C.VDL}（按头共享）`,
      f(A.gnorm,'307 GDN 内核内','2002 层内'),'z 来自 in_proj_qkvz——GDN 的输出门；无 matmul；逐元素，无 matmul'),
    R('L','proj','o_proj（QSA 层）','o = a·W_oᵀ',`o[B,S,${C.NH*C.HD}]⊗W_oᵀ[${C.NH*C.HD},${C.H}]→ y [B,S,${C.H}]`,
      `weight = ${C.NH*C.HD}×${C.H} = ${p(Wo)} \nflops = 2·S·${C.NH*C.HD}·${C.H}×${NF} 层 = ${pf(2*B*Sq*Wo*NF)}`,f(A.attO,'329 内 o_proj','2054 层内'),null),
    R('L','proj','out_proj（GDN 层）','o = h·W_outᵀ',`h[B,S,${ZD}]⊗W_outᵀ[${ZD},${C.H}]→ y [B,S,${C.H}]`,
      `weight = ${ZD}×${C.H} = ${p(Wout)} \nflops = 2·S·${ZD}·${C.H}×${NL} 层 = ${pf(2*B*Sq*Wout*NL)}`,f('461 内 out_proj','307 GDN out_proj','2002 层内'),
      `与 o_proj 同宽（${ZD}→${C.H}）——两类层共用"输出投影"位置`),
    R('L','elem','HC 注回 4 流（attn 后）','x₄ ← x₄ + o ⊗ 2σ(W_inject·RMSNorm₄(x₄)/4)',
      `y [B,S,${C.H}]⊗W_injᵀ[${C.H},${HX}]→ I[B,S,${HX}] →x₄+I⊙2σ→ x₄′ [B,S,${HX}]`,
      `weight = inject ${C.HCN}×${HX} = ${p(C.HCN*HX)}/组`,
      f(A.inj1,'359 GatedResidual 注入','2054/2002 层内'),'注入权重按流各一份——Hyper-Connections 的可学习残差；逐元素广播'),
    R('L','proj','Hyper-Connections mlp 组（4 流→1 流）','同 attn 组：down∥up 低秩门 → 4 流加权平均',
      `x₄ [B,S,${HX}]⊗W_downᵀ[${HX},${C.HCL}]→ g⊗W_upᵀ[${C.HCL},${HX}]→Σ→ y₁ [B,S,${C.H}]`,
      `weight = norm+down/up（无 inject）= ${p(HCM)}/组 \nflops = 2·S·2·${C.HCL}·${HX} = ${pf(2*B*Sq*2*C.HCL*HX)}`,
      f(A.hc2,'363 mlp_hyper_connection','2054/2002 层内'),null),
    R('L','moe','MoE 路由（softmax→top-8→重归一化）','s = x·W_rᵀ → softmax → top-8 → w/Σw',
      `x₁ [B,S,${C.H}]⊗W_rᵀ[${C.H},${C.E}]→ logits[B,S,${C.E}] →softmax→top8→ w[B,S,${C.AK}]`,
      `weight = ${C.H}×${C.E} = ${p(C.H*C.E)}/层 \nflops = 可忽略`,
      f(A.router,'181 Qwen4ExpSparseMoeBlock','FusedMoE 路由'),
      '推理路径无 aux-loss bias（router_aux_loss_coef 只进训练）'),
    R('L','moe','gate_proj（每激活专家 · ckpt 融合 3D）','g = x₂·W_gᵀ',`x₂ [B,S,${C.H}]⊗W_gᵀ[${C.H},${C.EI}]→ g_e[B,S,${C.EI}] ×${C.AK}（+共享 ×1）`,
      `weight = ${C.E}×${C.H}×${C.EI} = ${p(C.E*C.H*C.EI)}（仅 gate） \nflops = 2·S·(${C.AK}×${C.H}×${C.EI}+3×${C.H}×${C.SEI})×${C.L} 层 = ${pf(2*B*Sq*(C.AK*C.H*C.EI+3*C.H*C.SEI)*C.L)}`,
      f(A.exp,'181/258 FusedMoE','FusedMoE'),
      `experts.gate_up_proj 是 [${C.E},${2*C.EI},${C.H}] 3D 融合张量；专家中间维 ${C.EI}=H/4 细粒度；+1 共享专家（inter ${C.SEI}）`,'gu'),
    R('L','moe','up_proj（每激活专家）','u = x₂·W_uᵀ',`x₂ [B,S,${C.H}]⊗W_uᵀ[${C.H},${C.EI}]→ u_e[B,S,${C.EI}] ×${C.AK}（+共享）`,
      `weight = 与 gate 等大 = ${p(C.E*C.H*C.EI)} \nflops = 同 gate`,
      f(A.expU,'181 FusedMoE','FusedMoE'),
      `与 gate 同一输入并行；${C.AK+1} 路 = ${C.AK} 路由 + 1 共享`,'gu'),
    R('L','elem','SiLU(gate) × up ×9','h = SiLU(g) ⊙ u',`SiLU(g_e)⊙u_e→ h_e[B,S,${C.EI}] ×${C.AK+1}`,
      `逐元素`,f(A.expS,'FusedMoE 内核内','内核内'),'逐元素'),
    R('L','moe','down×8·路由加权 + 共享×σ(gate)','m = Σ wᵢ·(hᵢ·W_dᵀ) + σ(x·W_s)·shared(x)',
      `h_e[B,S,${C.EI}]⊗W_dᵀ[${C.EI},${C.H}]→ m_i [B,S,${C.H}] ×${C.AK+1} Σw→ m [B,S,${C.H}]`,
      `weight = down ${p(C.E*C.H*C.EI)} + 共享 ${p(3*C.H*C.SEI)} \nflops = 2·S·(${C.AK}×${C.H}×${C.EI}+3×${C.H}×${C.SEI})×${C.L} 层 = ${pf(2*B*Sq*(C.AK*C.H*C.EI+3*C.H*C.SEI)*C.L)}`,
      f(A.down,'258 routed experts','FusedMoE'),
      `读 ${C.AK+1}/${C.E+1} 专家是 ${C.aLbl} 的来源；共享专家输出过 H→1 Linear 再 σ 门控`),
    R('L','elem','HC 注回 4 流（mlp 后）','x₄ ← x₄ + m ⊗ 2σ(inject) → 进下一层',
      `m [B,S,${C.H}]⊗W_injᵀ[${C.H},${HX}]→ I⊙2σ+x₄→ x₄′ [B,S,${HX}]`,
      `weight = inject ${C.HCN}×${HX} = ${p(C.HCN*HX)}`,f(A.inj2,'363 GatedResidual 注入','2054/2002 层内'),'逐元素广播'),
    R('post','proj','塔顶 HC mixer（4 流→1 流）','x = mean₄ σ(up(silu(down(RMSNorm₄(x₄))/4))·x₄)（无注入）',
      `x₄ [B,S,${HX}]⊗W_downᵀ→ g[B,S,${C.HCL}]⊗W_upᵀ→Σ→ x [B,S,${C.H}]（兼 final norm）`,
      `weight = norm+down/up（无 inject）= ${p(HCM)}`,f(A.mixer,'common/hyperconnection.py','2278 模型级'),
      '它兼作 final norm——模型里没有独立的末端 RMSNorm'),
    R('post','head','lm_head','logits = x·W_lmᵀ',`x [B,S,${C.H}]⊗W_lmᵀ[${C.H},${C.V}]→ logits [B,S,${C.V}]`,
      `weight = ${C.H}×${C.V} = ${p(C.H*C.V)} \nflops = 2·S·${C.H}·${C.V} = ${pf(2*B*Sq*C.H*C.V)}`,
      f(A.lm,'848 ParallelLMHead · 1028 compute_logits','2520'),
      'untied；MTP 模块（1 层 full+QSA+MoE，ckpt ${C.mtpB}）可做投机解码——transformers 不加载 mtp.*，SGLang 有 _mtp，vLLM 有 nvidia/mtp.py Qwen4ExpMTP'),
    R('post','io','logits → 采样','p = softmax(logits/T) · top-k/top-p 重采样',
      `logits [B,${Q},${C.V}]`,
      'softmax/top-p/top-k',null,'transformers: GenerationMixin；vLLM: 采样在 engine core；SGLang: sampler 在调度层；matmul 之外'),
  ];},
  paramTable(){return `
<tr><td>Embedding V×H</td><td class="num">${p(C.V*C.H)}</td></tr>
<tr><td>每 QSA full-attn 层 q(含 gate)+k+v+o+indexer</td><td class="num">${p(ATTW+2*C.HD+IDXW+2*C.IHD)}</td></tr>
<tr><td>× ${NF} 层</td><td class="num">${p(NF*(ATTW+2*C.HD+IDXW+2*C.IHD))}</td></tr>
<tr><td>每 GDN 层 qkvz+ba+conv+out+小参数</td><td class="num">${p(GDNP+C.VDL+2*C.NVL)}</td></tr>
<tr><td>× ${NL} 层</td><td class="num">${p(NL*(GDNP+C.VDL+2*C.NVL))}</td></tr>
<tr><td>每层 Hyper-Connections ×2 组 · ×${C.L} 层</td><td class="num">${p(C.L*2*HCG)}</td></tr>
<tr><td>每层 MoE：${C.E} 专家+1 共享+路由 · ×${C.L} 层</td><td class="num">${p(C.L*FFC)}</td></tr>
<tr><td>PLE（第 2 层）投影+conv</td><td class="num">${p(PLEw)}</td></tr>
<tr><td>PLE ngram 素数哈希表 ${C.NGROWS}×${C.NGHED}</td><td class="num">${p(NGRAM)}</td></tr>
<tr><td>塔顶 mixer + lm_head</td><td class="num">${p(HCM+C.H*C.V)}</td></tr>
<tr><td><b>文本塔总参数（含 PLE 表）</b></td><td class="num"><b>${(TOT/1e9).toFixed(2)}B</b></td></tr>
<tr><td>ckpt 里另有：MTP ×1（${C.mtpB}）+ vision 塔（${C.visB}）</td><td class="num">≈${C.sideSum}</td></tr>
<tr><td><b>ckpt 实测 total_size ÷ 2 = ${C.ckB}（推导 diff 0）</b></td><td class="num"><b>${C.ckB}</b></td></tr>
<tr><td>激活参数（含 embed/lm；PLE 表按查表不计 · 卡上 ${C.aLbl}）</td><td class="num">${p(LIN+C.H*C.V)}（不含 embed/lm ${p(LIN-C.V*C.H)}）</td></tr>
<tr><td>权重显存（文本塔 bf16）</td><td class="num">${pb(TOT*C.DT)}</td></tr>`;},
  kvTable(st){return `
<tr><td>QSA 层每 token 2·${C.NKV}KV·${C.HD}·bf16</td><td class="num">${pb(2*C.NKV*C.HD*C.DT)}</td></tr>
<tr><td>× ${NF} QSA 层</td><td class="num">${pb(kvT)}/token</td></tr>
<tr><td>+ 压缩组缓存 ${C.IHD}维/4tok ×${NF} 层</td><td class="num">${pb(grpT)}/token</td></tr>
<tr><td>S′=${st.SP} 时（读端 ≤${C.BUD}/层）</td><td class="num">${pb(st.SP*(kvT+grpT))}</td></tr>
<tr><td>拉满 ctx=${C.CTX}</td><td class="num">${pb(C.CTX*(kvT+grpT))}/条序列</td></tr>
<tr><td>GDN 层 state ${C.NVL}×${C.KDL}×${C.VDL}·bf16</td><td class="num">${pb(C.NVL*C.KDL*C.VDL*C.DT)}/层</td></tr>
<tr><td>× ${NL} 层 + conv 窗 · 常数</td><td class="num">${pb(stTot)}/条序列（不随 S′ 涨）</td></tr>
<tr><td>对照：${C.L} 层全稠密 GQA</td><td class="num">${pb(C.L*2*C.NKV*C.HD*C.DT)}/token（×${Math.round(C.L/NF)}）</td></tr>`;}
 };
}

const MODELS={
  q4m:qwen4Model({H:2048,L:40,NH:16,NKV:2,HD:256,NKL:16,KDL:128,NVL:32,VDL:128,K:4,E:256,AK:8,EI:512,SEI:512,
    IHN:4,IHK:1,IHD:128,GR:4,BUD:2048,HCN:4,HCL:256,PCK:4,PED:2048,NGROWS:160003584,NGHED:128,
    V:248320,DT:2,CTX:1048576,
    name:'Qwen4-35B-A3B',slug:'qwen4-35b-a3b',archImg:'arch/qwen4-35b-a3b.webp',pipeImg:'arch/qwen4-35b-a3b-pipeline.png',
    ctxH:'1M',ngb:'10,000,000',NGH:16,aLbl:'A3B',visB:'0.45B',mtpB:'0.86B',sideSum:'1.31B',ckB:'56.82B',
    visLbl:'多模态：vision 塔 27×1152（未解剖）',
    ckptLbl:'ckpt 56.8B：文本 55.5+MTP 0.86+vision 0.45（字节 diff 0）',
    ref:{T:{f:'transformers:src/transformers/models/qwen4_moe/modeling_qwen4_moe.py',sha:'cff9901b 2026-12-04'},
         V:{f:'vllm:vllm/models/qwen4_exp/nvidia/model.py（+common/hyperconnection·qsa_indexer·ngram_embedding）',sha:'f7a4f898 2026-12-06'},
         S:{f:'sglang:python/sglang/srt/models/qwen4_exp.py（+ _mtp / _ple_table）',sha:'37c6b4cf 2026-12-03'}},
    anchors:{embed:'1587 embed_tokens · repeat 1662',ple:'912 PLELayer · 796 NGramEmbedding',rope:'1040 RotaryEmbedding · 调用 1661',
      hc1:'1491 GatedResidual · 调用 1552',attQ:'1399 Attention 内 chunk',attKV:'1399 Attention 内',attNorm:'1399 内 q_norm/k_norm',
      attCache:'1399 内 cache.update',attMask:'1399 内 build_attention_mask_from_topk',attO:'1399 内 o_proj',
      idx:'1292 QSAIndexer（1116 组 · 1182 选择）',gdn:'461 GatedDeltaNet',conv:'461 内 conv1d · kernel 243/385',
      delta:'243/385 gated_delta_rule',gnorm:'104 RMSNormGated · 461 内',idx1:'1116 prepare_compression_groups · 1292 打分',
      idx2:'1182 select_compression_indices',inj1:'1564 injection',hc2:'1491 GatedResidual · 调用 1567',router:'716-725 TopKRouter',
      exp:'698 experts.gate_up_proj chunk',expU:'698 同一 GEMM chunk',expS:'699',down:'700-701 · 743-745 shared gate',
      inj2:'1570 injection',mixer:'1592/1675 hyper_connection_mixer',lm:'2482 ForCausalLM'}}),
  q38m:qwen4Model({H:2560,L:48,NH:24,NKV:2,HD:256,NKL:16,KDL:128,NVL:48,VDL:128,K:4,E:512,AK:10,EI:640,SEI:640,
    IHN:4,IHK:1,IHD:128,GR:4,BUD:2048,HCN:4,HCL:320,PCK:4,PED:2560,NGROWS:320001536,NGHED:160,
    V:248320,DT:2,CTX:262144,
    name:'Qwen3.8-Flash-Next-125B-A6B',slug:'qwen3-8-flash-next-125b-a6b',archImg:'arch/qwen3-8-flash-next-125b-a6b.webp',pipeImg:'arch/qwen3-8-flash-next-125b-a6b-pipeline.png',
    ctxH:'256K',ngb:'20,000,000',NGH:16,aLbl:'A6B',visB:'0.45B',mtpB:'2.61B',sideSum:'3.06B',ckB:'180.00B',
    visLbl:'多模态：vision 塔 27×1152（未解剖）',
    ckptLbl:'ckpt 180.0B：文本塔 176.9（含 PLE 表 51.2）+MTP 2.61+vision 0.45（字节 diff 0）',
    ref:{T:{f:'transformers:src/transformers/models/qwen4_exp/modeling_qwen4_exp.py',sha:'cff9901b 2026-12-04'},
         V:{f:'vllm:vllm/models/qwen4_exp/nvidia/model.py（+common/hyperconnection·qsa_indexer·ngram_embedding）',sha:'f7a4f898 2026-12-06'},
         S:{f:'sglang:python/sglang/srt/models/qwen4_exp.py（+ _mtp / _ple_table）',sha:'37c6b4cf 2026-12-03'}},
    anchors:{embed:'1599 embed_tokens · repeat 1674',ple:'1406 PLELayer · 1290 NGramEmbedding',rope:'88 TextRotaryEmbedding',
      hc1:'1213 GatedResidual · 调用 1517',attQ:'1022 Attention 内',attKV:'1022 Attention 内',attNorm:'1022 内 q_norm/k_norm',
      attCache:'1022 内 cache.update',attMask:'1022 内 · select_topk 727',attO:'1022 内 o_proj',
      idx:'915 QSAIndexer（739 组 · 805 选择）',gdn:'537 GatedDeltaNet',conv:'537 内 · 257 causal_conv1d',
      delta:'319/461 gated_delta_rule',gnorm:'180 RMSNormGated · 537 内',idx1:'739 prepare_compression_groups · 915 打分',
      idx2:'805 select_compression_indices',inj1:'1240/1529 injection',hc2:'1213 GatedResidual · 调用 1532',router:'1170 TopKRouter',
      exp:'1139/1161 gate_up_proj',expU:'1161 同一 GEMM',expS:'1161 SiLU',down:'1131 Experts · 1197/1206 shared gate',
      inj2:'1535 injection',mixer:'1604/1687 hyper_connection_mixer',lm:'2607 ForConditionalGeneration'}}),
  q36d:qwen36Model({H:5120,L:64,NH:24,NKV:4,HD:256,NKL:16,KDL:128,NVL:48,VDL:128,K:4,I:17408,moe:false,V:248320,DT:2,CTX:262144}),
  q36m:qwen36Model({H:2048,L:40,NH:16,NKV:2,HD:256,NKL:16,KDL:128,NVL:32,VDL:128,K:4,E:256,AK:8,EI:512,SEI:512,moe:true,V:248320,DT:2,CTX:262144}),
  dsv41f:dsv41fModel(),
  dsv4p:dsv4pModel(),
  dsv3:dsModel(),
  llama31:llamaModel()};
let cur=MODELS.q4m;
// 模型 tab 按发布时间倒序（新在前）；日期与 categories manifest / models.json 同步维护
const MDATE={q4m:'2026-12-03', q38m:'2026-08-26', dsv41f:'2026-09-10', dsv4p:'2026-04-24',
  q36d:'2026-04-22', q36m:'2026-04-15', dsv3:'2024-12-26', llama31:'2024-07-23'};
const MSHORT={q4m:'Qwen4 35B-A3B', q38m:'Qwen3.8-Flash-Next', dsv41f:'DeepSeek-V4.1-Flash',
  dsv4p:'DeepSeek-V4-Pro', q36d:'Qwen3.6-27B', q36m:'Qwen3.6-35B-A3B', dsv3:'DeepSeek V3', llama31:'Llama-3.1-8B'};

function badge(rf){
  if(!rf) return '';
  return '<span class="fw-refs">'+['T','V','S'].filter(k=>rf[k]).map(
    k=>`<b style="background:${KINDC[k]}" data-k="${k}" data-l="${rf[k]}">${k}</b>`).join('')+'</span>';
}
const KINDC={T:'#3f9d5c',V:'#3f7fc1',S:'#e08214'};
function stage(r){
  return `<div class="fw-stage" style="border-left-color:${KIND[r.kind].c}">`+
    `<div class="nm">${r.nm}${badge(r.rf)}</div>`+
    (r.calc?`<div class="calc">${r.calc}</div>`:'')+
    `<div class="sh">${r.shp}</div>`+
    r.fl.split('\n').map(l=>`<div class="${l.startsWith('flops')?'fo':'wt'}">${l}</div>`).join('')+
    (r.note?`<div class="nt">${r.note}</div>`:'')+`</div>`;
}
function chain(a){
  const out=[]; let i=0;
  while(i<a.length){
    const s=a[i];
    if(s.par){
      let j=i; while(j<a.length&&a[j].par===s.par) j++;
      out.push(`<div class="fw-parg"><div class="fw-parlab">∥ 并行 · 同一输入同时算（框架常融成一次 GEMM）</div>`+
        `<div class="fw-par">`+a.slice(i,j).map(stage).join('')+`</div></div>`);
      i=j;
    } else { out.push(stage(s)); i++; }
  }
  return out.join('<div class="fw-arrow">↓</div>');
}
function flow(){
  const rs=cur.rows(st);
  const pre=rs.filter(r=>r.g==='pre'), L=rs.filter(r=>r.g==='L'), post=rs.filter(r=>r.g==='post');
  document.getElementById('fw-flow').innerHTML =
    chain(pre)+`<div class="fw-arrow">↓</div>`+
    `<div class="fw-layers"><div class="fw-head">${cur.head(st)}</div>`+
    cur.bands.map((b,bi)=>(bi?'<div class="fw-arrow">↓</div>':'')+
      `<div class="fw-layers sub sub-${b.cls}"><div class="fw-head">${b.h}</div>`+
      chain(L.slice(cur.bands.slice(0,bi).reduce((s,x)=>s+x.n,0),
                    cur.bands.slice(0,bi+1).reduce((s,x)=>s+x.n,0)))+`</div>`).join('')+
    `</div>`+`<div class="fw-arrow">↓</div>`+chain(post);
  document.querySelectorAll('#fw-flow .fw-refs b').forEach(b=>{
    b.addEventListener('mouseenter',ev=>{
      const k=b.dataset.k, R=cur.REF[k];
      showTip(`<b>${k} = ${R.f}</b><div class="row">commit @${R.sha}</div>`+
              `<div class="row">:${b.dataset.l}</div>`,ev);});
    b.addEventListener('mousemove',moveTip);
    b.addEventListener('mouseleave',()=>tip.style.display='none');
  });
  document.getElementById('fw-flownote').textContent = cur.flownote;
}
function side(){
  const m=cur;
  document.getElementById('cap-fw').textContent =
    `${m.name} · 一次 forward · 每个算子：计算式 · 矩阵流（输入 shape ⊗ 权重 → 中间 shape → 输出 shape）· shape 记法 [B,S,H] · 矩阵乘 FLOPs = 2·M·K·N`;
  const archCard = m.arch.img
    ? `<div class="fw-card"><h3>架构图 · ${m.name}</h3><img src="${m.arch.img}" alt="${m.name} 架构图"><div class="fw-note">${m.arch.note}</div></div>`
    : `<div class="fw-card"><h3>架构图 · ${m.name}</h3><div class="fw-note">${m.arch.note}</div></div>`;
  const pipeCard = m.arch.pipe
    ? `<div class="fw-card"><h3>前向管线图 · ${m.name}</h3><img src="${m.arch.pipe.img}" alt="${m.name} 前向管线图"><div class="fw-note">${m.arch.pipe.note}</div></div>`
    : '';
  document.getElementById('fw-side').innerHTML = archCard + pipeCard
    +`<div class="fw-card"><h3>config.json（官方，直译）</h3><div>${m.chips.map(c=>`<span class="fw-chip">${c}</span>`).join('')}</div></div>`
    +`<div class="fw-card"><h3>参数量拆解</h3><table>${m.paramTable()}</table></div>`
    +`<div class="fw-card"><h3 id="hPre">预填充</h3><table id="tPre"></table></div>`
    +`<div class="fw-card"><h3 id="hDec">decode · 每个 token</h3><table id="tDec"></table></div>`
    +`<div class="fw-card"><h3>KV cache</h3><table id="tKv"></table></div>`;
}
function upd(){
  const B=st.B, S=st.S, SP=st.SP, m=cur;
  document.getElementById('hPre').textContent=`预填充 · B=${B}, S=${S}`;
  document.getElementById('hDec').textContent=`decode · 每 token · B=${B}, 已生成 S′=${SP}`;
  const linP=2*B*S*m.LIN, attP=m.attFlops(B,S,S/2), totP=linP+attP;
  document.getElementById('tPre').innerHTML=`
<tr><td>token 数 B·S</td><td class="num">${(B*S).toLocaleString()}</td></tr>
<tr><td>线性投影 2·B·S·${p(m.LIN)}</td><td class="num">${pf(linP)}</td></tr>
<tr><td>注意力（因果平均 S̄=S/2）</td><td class="num">${pf(attP)}</td></tr>
<tr><td><b>合计</b></td><td class="num"><b>${pf(totP)}</b></td></tr>
<tr><td>A800(312TF) 理想 / ≈MFU50%</td><td class="num">≈${(totP/312e12).toFixed(2)}s / ≈${(totP/156e12).toFixed(2)}s</td></tr>`;
  const linD=2*B*m.LIN, attD=m.attFlops(B,1,SP), totD=linD+attD;
  const wB=m.wBytes, kvB=m.kvRead?m.kvRead(st):B*SP*m.kvTokTot;
  document.getElementById('tDec').innerHTML=`
<tr><td>线性投影 2·B·${p(m.LIN)}</td><td class="num">${pf(linD)}</td></tr>
<tr><td>注意力（对 S′）</td><td class="num">${pf(attD)}</td></tr>
<tr><td><b>每 token 合计 ≈ 2N（激活）</b></td><td class="num"><b>${pf(totD)}</b></td></tr>
<tr><td>${m.wLabel}</td><td class="num">${pb(wB)}</td></tr>
<tr><td>${m.kvRow||`读 KV B·S′·${pb(m.kvTokTot)}/token`}</td><td class="num">${pb(kvB)}</td></tr>
<tr><td>访存下限 @2TB/s · 算力 @312TF</td><td class="num">≈${((wB+kvB)/2e12*1e3).toFixed(1)}ms · ${(totD/312e12*1e3).toFixed(2)}ms</td></tr>
<tr><td>结论</td><td class="num">${(()=>{const r=(wB+kvB)/2e12/(totD/312e12);
  return r>=1.2?`慢 ${Math.round(r)}× → 带宽受限`:'访存与算力同量级（稀疏/压缩注意力把 FLOPs 抬上来了）';})()}</td></tr>`;
  document.getElementById('tKv').innerHTML=m.kvTable(st);
}
function ctl(){
  const OPT=[1024,4096,8192,16384,32768,65536,131072,262144];
  const lab=v=>(v/1024)+'k';
  const sel=(id,cur)=>`<select id="${id}">`+OPT.map(v=>
    `<option value="${v}"${v===cur?' selected':''}>${lab(v)} = ${v.toLocaleString('en-US')}</option>`).join('')+`</select>`;
  const setModel=k=>{cur=MODELS[k];
    document.querySelectorAll('#fw-tabs button').forEach(b=>b.classList.toggle('on',b.dataset.m===k));
    side(); flow(); upd();};
  document.getElementById('fw-ctl').innerHTML=
    `<div class="fw-row"><span class="fw-tabs" id="fw-tabs">${Object.entries(MODELS)
      .sort((a,b)=>(MDATE[b[0]]||'').localeCompare(MDATE[a[0]]||''))
      .map(([k,m])=>`<button data-m="${k}" title="${m.name} · 发布 ${MDATE[k]||'?'}"${MODELS[k]===cur?' class="on"':''}>`+
      `${MSHORT[k]||m.name}<i>${(MDATE[k]||'').slice(2).replace(/-/g,'·')}</i></button>`).join('')}</span></div>`+
    `<div class="fw-row"><span class="modes"><button id="fw-pre" class="on">预填充</button><button id="fw-dec">decode（逐 token）</button></span>`+
    `<label>B <input id="fwB" type="number" value="1" min="1" max="512"></label>`+
    `<label>预填充 S ${sel('fwS',st.S)}</label>`+
    `<label>已生成 S′ ${sel('fwSP',st.SP)}</label></div>`;
  const bind=(id,f)=>document.getElementById(id).addEventListener('input',e=>{
    const v=Math.max(1,Math.floor(+e.target.value||1)); f(v); flow(); upd();});
  bind('fwB',v=>st.B=v); bind('fwS',v=>st.S=v); bind('fwSP',v=>st.SP=v);
  document.getElementById('fw-tabs').addEventListener('click',e=>{
    const k=e.target&&e.target.dataset&&e.target.dataset.m; if(k) setModel(k);});
  const bp=document.getElementById('fw-pre'), bd=document.getElementById('fw-dec');
  const setM=m=>{st.mode=m; bp.classList.toggle('on',m==='prefill'); bd.classList.toggle('on',m==='decode'); flow();};
  bp.onclick=()=>setM('prefill'); bd.onclick=()=>setM('decode');
}
side(); ctl(); flow(); upd();


const lb=document.createElement('div'); lb.id='fw-lb'; lb.innerHTML='<img alt="放大图">';
document.body.appendChild(lb);
const lbImg=lb.querySelector('img');
let z=1,px=0,py=0,drag=null;
const rz=()=>{lbImg.style.transform=`translate(${px}px,${py}px) scale(${z})`;lb.style.cursor=z>1?'grab':'zoom-out';};
const rz0=()=>{z=1;px=0;py=0;drag=null;rz();};
lb.addEventListener('click',e=>{if(z>1&&e.target===lbImg)return;lb.classList.remove('on');rz0();});
lb.addEventListener('wheel',e=>{e.preventDefault();
  z=Math.min(8,Math.max(1,z*(e.deltaY<0?1.15:1/1.15)));
  if(z<=1){px=0;py=0;}
  rz();},{passive:false});
lb.addEventListener('pointerdown',e=>{if(z<=1)return;drag={x:e.clientX-px,y:e.clientY-py};lb.style.cursor='grabbing';});
lb.addEventListener('pointermove',e=>{if(!drag)return;px=e.clientX-drag.x;py=e.clientY-drag.y;rz();});
lb.addEventListener('pointerup',()=>{if(drag){drag=null;rz();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){lb.classList.remove('on');rz0();}});
document.getElementById('fw-side').addEventListener('click',e=>{
  const t=e.target;
  if(t.tagName==='IMG'){lbImg.src=t.src;lbImg.alt=t.alt;rz0();lb.classList.add('on');}
});
})();
