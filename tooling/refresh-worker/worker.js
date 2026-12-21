// hangshi「⚡ 拉取新数据」中转 —— Cloudflare Worker
// 作用：让静态页面能安全地触发 GitHub Actions 重新生成数据（PAT 只存在 Worker 服务端，
// 页面永远碰不到它）。页面上线后 glorysdj 只需部署本 Worker 并把 URL 填进 index.html 的 __RF_BACKEND。
//
// 需要两个 Secret（wrangler secret put 或 CF 控制台 Settings→Bindings 配置）：
//   GH_PAT      fine-grained PAT：只授权 hangshi 一个仓、Permissions→Actions: Write 即可
//   SHARED_KEY  自定长随机串，与前端 JS 里 RF_KEY 一致（防乱枪扫描，非高价值秘密）
const REPO = 'glorysdj/hangshi';
const WF = 'update-models.yml';

async function gh(path, env, init = {}) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GH_PAT}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'hangshi-refresh-worker',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

export default {
  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const json = (o, status = 200) =>
      new Response(JSON.stringify(o), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });

    const url = new URL(req.url);

    // 触发一次 update-models（已在跑/排队则不重复触发，直接回报现状）
    if (url.pathname === '/dispatch') {
      if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
      if (!env.GH_PAT || !env.SHARED_KEY) return json({ error: 'worker env not set (GH_PAT/SHARED_KEY)' }, 500);
      let body = {};
      try { body = await req.json(); } catch (e) { /* fallthrough */ }
      if (body.key !== env.SHARED_KEY) return json({ error: 'unauthorized' }, 401);
      const busy = await gh(`actions/workflows/${WF}/runs?per_page=5&status=in_progress`, env);
      const running = (busy.body.workflow_runs || []).filter(
        r => r.status === 'in_progress' || r.status === 'queued');
      if (running.length)
        return json({ ok: true, already: true, run_id: running[0].id, status: running[0].status });
      const d = await gh(`actions/workflows/${WF}/dispatches`, env, {
        method: 'POST',
        body: JSON.stringify({ ref: 'main' }),
      });
      return json({ ok: d.status === 204, http: d.status, gh_body: d.body },
                  d.status === 204 ? 200 : 502);
    }

    // 最新一次 run 的状态（前端轮询用；只读，无密钥也可公开）
    if (url.pathname === '/status') {
      const r = await gh(`actions/workflows/${WF}/runs?per_page=1`, env);
      const run = (r.body.workflow_runs || [])[0] || {};
      return json({
        ok: r.status === 200,
        run_id: run.id, status: run.status, conclusion: run.conclusion,
        updated_at: run.updated_at, html_url: run.html_url,
      });
    }

    return json({ service: 'hangshi-refresh', ok: true });
  },
};
