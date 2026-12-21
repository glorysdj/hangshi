# hangshi-refresh Worker 部署（只需做一次）

让站点的「⚡ 拉取新数据」按钮能真正触发后台重新生成数据。
PAT 只存在 Worker 服务端，页面代码里永远没有凭据。全程免费（CF Workers 免费档 10 万请求/天；
GitHub 公开仓 Actions 分钟数无限）。

## 1. 建 GitHub fine-grained PAT（1 分钟）

1. 打开 https://github.com/settings/personal-access-tokens/new
2. Resource owner = glorysdj；Repository access 选 **Only select repositories → hangshi**
3. Permissions 只加一项：**Actions → Write**（其余全部 No access）
4. Expiration 按自己习惯（建议 90 天，到期重建后 `wrangler secret put GH_PAT` 重贴一次）
5. 生成后复制 token，**不要发到聊天里**

## 2. 部署 Worker（glorysdj 本机终端跑，Ice Bear 不碰凭据）

```bash
cd ~/glorysdj/github/hangshi/tooling/refresh-worker
npx wrangler@latest login          # 弹浏览器登录/注册 Cloudflare（免费）
npx wrangler secret put GH_PAT     # 粘贴上面建的 token（输入不回显）
openssl rand -hex 24               # 生成共享密钥，记下来
npx wrangler secret put SHARED_KEY # 粘贴上面生成的随机串
npx wrangler@latest deploy         # 输出 https://hangshi-refresh.<子域>.workers.dev
```

## 3. 回填前端（Ice Bear 接手）

把 deploy 输出的 URL 和 SHARED_KEY 告诉 Ice Bear（SHARED_KEY 会明文进前端 JS，
它只防乱枪扫描、不防定向攻击——最坏后果是别人替我们跑一次免费 workflow，无安全风险），
Ice Bear 填进 `index.html` 的 `__RF_BACKEND` / `RF_KEY` 并 commit 上线。

## 4. 自检

```bash
curl -s https://hangshi-refresh.<子域>.workers.dev/            # {"service":"hangshi-refresh","ok":true}
curl -s https://hangshi-refresh.<子域>.workers.dev/status      # 最新 run 状态
curl -s -X POST -H 'Content-Type: application/json' \
     -d '{"key":"错的"}' https://hangshi-refresh.<子域>.workers.dev/dispatch   # {"error":"unauthorized"}
```
