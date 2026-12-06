#!/usr/bin/env node
// excalidraw → PNG headless export (system Chrome + @excalidraw/utils; Cascadia 字体由 bundle 内嵌，
// 与 excalidraw.com 手工导出一致)。
//
//   一次性装依赖（大陆网络走 npmmirror）：
//     cd tooling/excalidraw-export && npm i puppeteer-core @excalidraw/utils --registry=https://registry.npmmirror.com
//   用法（仓库根目录）：
//     node tooling/excalidraw-export/export.mjs assets/qwen4-35b-a3b-pipeline.excalidraw assets/qwen4-35b-a3b-pipeline.png
//     可选：第三个参数 widthOrHeight（默认 8608，长边像素；旧图 8608=2152×4），--svg <path> 另存 SVG 便于审布局。
//     输出落在 assets/ 或 web/arch/ 时自动镜像同步另一处（README 用 assets/，页面 img 用 web/arch/，两份必须一致）。
//
// 踩过的坑（@excalidraw/utils 0.1.9）：
//   - API 是单对象：exportScene({type:'png', data:{elements,appState,files}, config:{widthOrHeight, exportPadding}})
//   - config 里没有 exportScale——放大用 widthOrHeight/maxWidthOrHeight
//   - type:'svg' 返回 SVGSVGElement（不是 Blob），type:'png' 返回 Blob
//   - 不导出 restoreElements，也不需要——exportScene 渲染时会按容器宽自动重排 bound text
//   - 元素存储的 width/height 可能虚增（如回环箭头），bbox 以渲染实测为准，别拿 JSON bbox 下结论
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME_PATH
  ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const argv = process.argv.slice(2);
const svgOutIdx = argv.indexOf('--svg');
const svgOut = svgOutIdx >= 0 ? argv[svgOutIdx + 1] : null;
const pos = argv.filter((a, i) => a !== '--svg' && !(svgOutIdx >= 0 && i === svgOutIdx + 1) && !a.startsWith('-'));
const [scenePath, outPng, widthOrHeight = '8608'] = pos;
if (!scenePath || !outPng) {
  console.error('usage: export.mjs <scene.excalidraw> <out.png> [widthOrHeight=8608] [--svg <out.svg>]');
  process.exit(1);
}

const scene = JSON.parse(fs.readFileSync(scenePath, 'utf8'));
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--allow-file-access-from-files', '--font-render-hinting=none'],
});
try {
  const page = await browser.newPage();
  await page.goto(`file://${path.join(HERE, 'page.html')}`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.ready === true', { timeout: 20000 });
  const res = await page.evaluate(async (scene, woh) => {
    const { exportScene } = window.EX;
    const data = { elements: scene.elements, appState: scene.appState || {}, files: scene.files || {} };
    const r = await exportScene({ type: 'png', data, config: { exportPadding: 32, widthOrHeight: woh.value } });
    const bytes = Array.from(new Uint8Array(await r.arrayBuffer()));
    let svg = null;
    if (woh.svgOut) {
      const el = await exportScene({ type: 'svg', data, config: { exportPadding: 32 } });
      svg = new XMLSerializer().serializeToString(el);
    }
    return { bytes, svg };
  }, scene, svgOut ? { value: +widthOrHeight, svgOut: true } : { value: +widthOrHeight });
  fs.writeFileSync(outPng, Buffer.from(res.bytes));
  if (res.svg && svgOut) fs.writeFileSync(svgOut, res.svg);
  let mirrored = '';
  const pairs = [['assets/', 'web/arch/'], ['web/arch/', 'assets/']];
  for (const [from, to] of pairs) {
    if (outPng.includes(from) && !outPng.includes(to)) {
      const alt = outPng.replace(from, to);
      if (fs.existsSync(path.dirname(alt))) {
        fs.copyFileSync(outPng, alt);
        mirrored = ` + mirrored → ${alt}`;
        break;
      }
    }
  }
  console.log(`wrote ${outPng} (${res.bytes.length} bytes)` + (res.svg ? ` + ${svgOut}` : '') + mirrored);
} finally {
  await browser.close();
}
