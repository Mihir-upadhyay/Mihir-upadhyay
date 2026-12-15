// Builds a preview page showing the README in light and dark at GitHub's width.
//   node profile/preview.mjs                -> profile/preview/index.html (links the card files)
//   node profile/preview.mjs --inline FILE  -> one standalone HTML file with the cards embedded
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { buildReadme } from './lib/readme.mjs';

const cfg = JSON.parse(readFileSync('profile/config.json', 'utf8'));
const i = process.argv.indexOf('--inline');
const inline = i > -1, out = inline ? process.argv[i + 1] : 'profile/preview/index.html';
const src = inline
  ? (n, t) => `data:image/svg+xml;base64,${readFileSync(`profile/cards/${n}-${t}.svg`).toString('base64')}`
  : (n, t) => `../cards/${n}-${t}.svg`;
const panel = t => `<section class="panel ${t}"><h2>${t} mode, 832px wide</h2><div class="md">${buildReadme(cfg, { mode: t, src, practice: false })}</div></section>`;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Profile preview</title><meta name="claude:search" content="Preview of an animated GitHub profile README made of square cards: header with pixel-art portrait and name, git log about card, stack tiles, stats towers, language grid, contribution streak, project cards, links and footer. Shown in GitHub light mode and dark mode.">
<style>:root{box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);--pg:#d8dde3}@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--pg:#1b1f24}}:root[data-theme=dark]{--pg:#1b1f24}body{margin:0;padding:24px;background:var(--pg);font:14px system-ui,sans-serif}.wrap{display:flex;flex-direction:column;align-items:center;gap:24px}
.panel{width:832px;max-width:100%;box-sizing:content-box;padding:16px 0 24px;border:1px solid}.panel h2{margin:0 0 12px 16px;font-size:12px;font-weight:600;opacity:.6;text-transform:none}
.light{background:#fff;color:#1f2328;border-color:#d0d7de}.dark{background:#0d1117;color:#e6edf3;border-color:#30363d}
.md img{max-width:100%;vertical-align:top}.md a{display:inline-block}.md p{margin:0}</style></head>
<body><div class="wrap">${panel('light')}${panel('dark')}</div></body></html>`;
if (!inline) mkdirSync('profile/preview', { recursive: true });
writeFileSync(out, html);
console.log('Preview written to ' + out);
