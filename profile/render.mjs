// Draws every card twice (light and dark) into profile/cards/ and writes README.md.
import sharp from 'sharp';
import * as si from 'simple-icons';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { Card, mulberry32, hashSeed } from './lib/svg.mjs';
import { PIX, ICONS } from './lib/glyphs.mjs';
import { sampleData } from './lib/sample.mjs';
import { buildReadme } from './lib/readme.mjs';

const cfg = JSON.parse(readFileSync('profile/config.json', 'utf8'));
const DATA = 'profile/data/github.json';
const data = existsSync(DATA) ? JSON.parse(readFileSync(DATA, 'utf8')) : sampleData();
const sample = !!data.sample;
if (sample) console.log('No fetched data found: using sample data (cards will say "Sample data").');

const bySlug = new Map(Object.values(si).filter(v => v && typeof v === 'object' && v.slug && v.path).map(v => [v.slug, v]));
const fmtN = n => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n));
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const wrap = (s, n, lines) => {
  const out = []; let cur = '';
  for (const w of s.split(' ')) { if ((cur + ' ' + w).trim().length > n) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = clip(out[lines - 1] + '…', n); }
  return out;
};
const span = (a, b) => (a.slice(0, 4) === b.slice(0, 4) ? `${dateFmt(a)} – ${dateFmt(b)}, ${b.slice(0, 4)}` : `${dateFmt(a)}, ${a.slice(0, 4)} – ${dateFmt(b)}, ${b.slice(0, 4)}`);
const dateFmt = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function drawIcon(c, tool, x, y, size) {
  const k = tool.slug && bySlug.get(tool.slug), s = size / 24;
  if (k) c.path(k.path, { cls: 't', transform: `translate(${x} ${y}) scale(${s})` });
  else c.path(ICONS[tool.fallback || 'chip'], { cls: 'ts', transform: `translate(${x} ${y}) scale(${s})`, extra: ' stroke-width="1.7"' });
}

// ---------- photo -> 40x40 shades ----------
const N = 40;
const toShade = (r, theme) => 1 + Math.min(5, Math.floor((theme === 'dark' ? r : 1 - r) * 6));
function silhouette(theme) {
  const out = new Array(N * N).fill(0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const head = ((x - 20) / 8.5) ** 2 + ((y - 15) / 11) ** 2 <= 1;
    const body = ((x - 20) / 17) ** 2 + ((y - 41) / 13) ** 2 <= 1 && y >= 27;
    const neck = Math.abs(x - 20) <= 3.2 && y >= 24 && y < 27;
    if (head || body || neck) out[y * N + x] = toShade(Math.min(0.999, Math.max(0, 0.55 - (x - 20) * 0.025 - (y - 20) * 0.006)), theme);
  }
  return out;
}
async function photoShades(theme) {
  const file = cfg.photo && path.resolve(cfg.photo);
  if (!file || !existsSync(file)) return silhouette(theme);
  const norm = await sharp(file).rotate().toBuffer();
  let img = sharp(norm);
  if (cfg.photoCrop) {
    const m = await sharp(norm).metadata(), k = cfg.photoCrop;
    img = img.extract({ left: Math.round(k.left * m.width), top: Math.round(k.top * m.height), width: Math.round(k.width * m.width), height: Math.round(k.height * m.height) }).resize(N, N, { fit: 'cover' });
  } else img = img.resize(N, N, { fit: 'cover', position: 'attention' });
  const { data: px } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const col = i => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
  const border = [];
  for (let i = 0; i < N * N; i++) { const x = i % N, y = (i / N) | 0; if (x === 0 || y === 0 || x === N - 1 || y === N - 1) border.push(i); }
  const med = [0, 1, 2].map(ch => { const v = border.map(i => px[i * 3 + ch]).sort((a, b) => a - b); return v[v.length >> 1]; });
  const dist = i => Math.hypot(...col(i).map((v, ch) => v - med[ch]));
  const bd = border.map(dist).sort((a, b) => a - b);
  const thr = Math.max(34, bd[Math.floor(bd.length * 0.8)] * 1.4);
  const isBg = new Uint8Array(N * N), stack = [];
  for (const i of border) if (dist(i) < thr) { isBg[i] = 1; stack.push(i); }
  while (stack.length) {
    const i = stack.pop(), x = i % N, y = (i / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx; if (!isBg[j] && dist(j) < thr) { isBg[j] = 1; stack.push(j); }
    }
  }
  let subj = [...Array(N * N).keys()].filter(i => !isBg[i]);
  if (subj.length < 120) { isBg.fill(0); subj = [...Array(N * N).keys()]; }
  const luma = i => 0.299 * px[i * 3] + 0.587 * px[i * 3 + 1] + 0.114 * px[i * 3 + 2];
  subj.sort((a, b) => luma(a) - luma(b));
  const out = new Array(N * N).fill(0);
  subj.forEach((i, k) => { out[i] = toShade(k / Math.max(1, subj.length - 1), theme); });
  return out;
}

// ---------- cards ----------
async function header(theme) {
  const c = new Card(1280, 420, theme, { period: 13, label: `${cfg.name}: ${cfg.role}` });
  c.css += c.sh.map((v, i) => `.h${i}{fill:${v}}`).join('');
  const face = await photoShades(theme);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) c.rect(44 + x * 9, 30 + y * 9, 8, 8, { cls: 'h' + face[y * N + x], rx: 2, anim: c.anim('pop', (x + y) * 0.03) });

  const name = cfg.name.toUpperCase().slice(0, 8), cols = name.length * 6 - 1;
  const C = Math.max(cols + 6, 30), pitch = Math.min(24, Math.floor(800 / C)), R = 13, sq = pitch - 4;
  const gx = 440 + Math.floor((800 - C * pitch) / 2), gy = 36, offC = Math.floor((C - cols) / 2), offR = 3;
  const lit = [];
  [...name].forEach((ch, li) => (PIX[ch] || PIX[' ']).forEach((row, r) => [...row].forEach((b, k) => { if (b === '1') lit.push([offC + li * 6 + k, offR + r]); })));
  const rnd = mulberry32(hashSeed(cfg.username));
  for (let r = 0; r < R; r++) for (let x = 0; x < C; x++) {
    const p = rnd(), lvl = p < 0.52 ? 0 : p < 0.8 ? 1 : p < 0.95 ? 2 : 3;
    c.rect(gx + x * pitch, gy + r * pitch, sq, sq, { cls: 'q' + lvl, rx: 2, anim: c.anim('pop', x * 0.03 + rnd() * 0.3) });
  }
  for (const [x, r] of lit) c.rect(gx + x * pitch, gy + r * pitch, sq, sq, { cls: 'q4', rx: 2, anim: c.anim('pop', 1.9 + (x - offC) * 0.05) });
  c.defs.push(`<mask id="nm" maskUnits="userSpaceOnUse" x="0" y="0" width="1280" height="420"><rect width="1280" height="420" fill="#000"/>${lit.map(([x, r]) => `<rect x="${gx + x * pitch}" y="${gy + r * pitch}" width="${sq}" height="${sq}" rx="2" fill="#fff"/>`).join('')}</mask>` +
    `<linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
  c.raw(`<g mask="url(#nm)"><rect class="sw" x="${gx - pitch * 7}" y="${gy}" width="${pitch * 6}" height="${R * pitch}" fill="url(#sw)"/></g>`);
  const dist = C * pitch + pitch * 8;
  c.motion += `.sw{animation:sw 13s linear infinite}@keyframes sw{0%,36%{opacity:0;transform:translateX(0)}37%{opacity:1;transform:translateX(0)}50%{opacity:1;transform:translateX(${dist}px)}51%,64%{opacity:0;transform:translateX(${dist}px)}65%{opacity:0;transform:translateX(0)}66%{opacity:1;transform:translateX(0)}80%{opacity:1;transform:translateX(${dist}px)}81%,100%{opacity:0;transform:translateX(${dist}px)}}`;
  const ty = gy + R * pitch + 44, rs = Math.min(20, Math.floor(800 / (cfg.role.length * 0.6)));
  c.text(440, ty, cfg.role, { size: rs, weight: 700, anim: c.anim('rise', 3.2) });
  c.text(440, ty + 30, cfg.location, { size: 16, cls: 's', anim: c.anim('rise', 3.5) });
  return c;
}

async function about(theme) {
  const n = cfg.about.length, step = 0.9;
  const c = new Card(1280, 130 + n * 68, theme, { period: 12, label: 'git log --graph of what I am working on, newest first' });
  [2, 3, 4].forEach((q, i) => c.rect(32 + i * 20, 26, 12, 12, { cls: 'q' + q }));
  c.text(104, 37, 'git log --graph', { size: 14, cls: 's' });
  const y0 = 110;
  c.rect(62, y0 - 6, 4, (n - 1) * 68 + 6, { cls: 'q2 top', anim: c.anim('grow', 0.4, (n - 1) * step) });
  cfg.about.forEach((a, i) => {
    const y = y0 + i * 68, d = 0.4 + i * step, hash = createHash('sha1').update(a.message).digest('hex').slice(0, 7);
    c.rect(56, y - 14, 16, 16, { cls: i === 0 ? 'q4' : 'q3', anim: c.anim('pop', d) });
    c.text(100, y, hash, { size: 18, cls: 'a', anim: c.anim('rise', d + 0.1) });
    let mx = 200;
    if (i === 0) { c.text(200, y, '(HEAD -> main)', { size: 16, weight: 700, cls: 'a', anim: c.anim('rise', d + 0.15) }); mx = 360; }
    c.text(mx, y, clip(a.message, 60), { size: 20, anim: c.anim('rise', d + 0.2) });
    c.text(1240, y, a.when, { size: 16, cls: 's', anchor: 'end', anim: c.anim('rise', d + 0.25) });
  });
  return c;
}

async function stack(theme) {
  const tools = cfg.stack.slice(0, 16), per = 8, T = 136, G = 16, x0 = 40, rows = Math.ceil(tools.length / per);
  const c = new Card(1280, 84 + rows * (T + G) + 8, theme, { period: 12, label: 'Tech stack: ' + tools.map(t => t.name).join(', ') });
  c.text(40, 54, 'stack', { size: 22, weight: 700 });
  tools.forEach((t, i) => {
    const x = x0 + (i % per) * (T + G), y = 84 + Math.floor(i / per) * (T + G);
    c.open(c.anim('flip', 0.2 + i * 0.15, 0.7));
    c.rect(x, y, T, T, { cls: 'q0' });
    drawIcon(c, t, x + T / 2 - 24, y + 26, 48);
    c.text(x + T / 2, y + 108, t.name, { size: 14, anchor: 'middle' });
    c.close();
  });
  return c;
}

async function stats(theme) {
  const T = data.totals, items = [['commits', T.commits], ['PRs', T.pullRequests], ['issues', T.issues], ['stars', T.stars], ['repos', T.repos]];
  const vmax = Math.max(1, ...items.map(i => i[1])), H = 372;
  const c = new Card(630, H, theme, { period: 11, sample, label: 'GitHub stats as towers of blocks: ' + items.map(i => `${i[0]} ${i[1]}`).join(', ') });
  c.text(32, 44, 'stats', { size: 22, weight: 700 });
  c.text(32, 66, 'commits: last 12 months, the rest: all time', { size: 11, cls: 's' });
  c.sampleTag();
  const bottom = 316, bw = 64, bh = 16, gap = 4;
  items.forEach(([label, v], i) => {
    const x = 32 + i * 113 + (113 - bw) / 2, n = v <= 0 ? 0 : Math.max(1, Math.round(10 * Math.log1p(v) / Math.log1p(vmax)));
    for (let b = 0; b < n; b++) c.rect(x, bottom - (b + 1) * (bh + gap) + gap, bw, bh, { cls: b === n - 1 ? 'q4' : 'q3', anim: c.anim('drop', i * 0.25 + b * 0.08, 0.5) });
    c.text(x + bw / 2, bottom - n * (bh + gap) - 4, fmtN(v), { size: 20, weight: 700, anchor: 'middle', anim: c.anim('rise', i * 0.25 + n * 0.08 + 0.2) });
    c.text(x + bw / 2, bottom + 28, label, { size: 13, cls: 's', anchor: 'middle' });
  });
  return c;
}

async function languages(theme) {
  const all = data.languages.filter(l => l.size > 0), total = all.reduce((a, l) => a + l.size, 0) || 1;
  const top = all.slice(0, 4), rest = all.slice(4).reduce((a, l) => a + l.size, 0);
  const entries = top.map(l => ({ name: l.name, size: l.size }));
  if (rest > 0 || all.some(l => l.name === 'Other')) entries.push({ name: 'Other', size: rest || all.find(l => l.name === 'Other').size });
  const raw = entries.map(e => (e.size / total) * 100), pct = raw.map(Math.floor);
  let left = 100 - pct.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - pct[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { pct[i]++; left--; } });
  const c = new Card(630, 384, theme, { period: 12, sample, label: 'Languages: ' + entries.map((e, i) => `${e.name} ${pct[i]}%`).join(', ') });
  c.text(32, 44, 'languages', { size: 22, weight: 700 });
  c.sampleTag();
  const cls = ['q4', 'q3', 'q2', 'q1', 'q0 ln'];
  const sqs = []; entries.forEach((e, ei) => { for (let k = 0; k < pct[ei]; k++) sqs.push(ei); });
  sqs.forEach((ei, i) => c.rect(32 + (i % 10) * 28, 72 + Math.floor(i / 10) * 28, 24, 24, { cls: ei === entries.length - 1 && entries[ei].name === 'Other' ? 'q0 ln' : cls[ei], anim: c.anim('pop', 0.2 + i * 0.03, 0.4) }));
  entries.forEach((e, i) => {
    const y = 96 + i * 38, d = 0.6 + i * 0.5;
    c.rect(340, y - 14, 16, 16, { cls: e.name === 'Other' ? 'q0 ln' : cls[i], anim: c.anim('pop', d) });
    c.text(368, y, clip(e.name, 14), { size: 15, anim: c.anim('rise', d) });
    c.text(598, y, pct[i] + '%', { size: 15, cls: 's', anchor: 'end', anim: c.anim('rise', d) });
  });
  return c;
}

function streakInfo(days) {
  let best = { len: 0, s: 0, e: -1 }, run = 0, rs = 0;
  days.forEach((d, i) => { if (d.count > 0) { if (!run) rs = i; run++; if (run > best.len) best = { len: run, s: rs, e: i }; } else run = 0; });
  let i = days.length - 1; if (i >= 0 && days[i].count === 0) i--;
  const ce = i; let cl = 0; while (i >= 0 && days[i].count > 0) { cl++; i--; }
  return { best, cur: { len: cl, s: i + 1, e: ce } };
}
async function streak(theme) {
  const weeks = data.calendar.weeks, days = weeks.flat(), info = streakInfo(days);
  const max = Math.max(1, ...days.map(d => d.count)), px = 17, x0 = 32, y0 = 96;
  const c = new Card(1280, 262, theme, { period: 14, sample, label: `Contribution graph, last 12 months. ${data.calendar.total} contributions, current streak ${info.cur.len} days, longest streak ${info.best.len} days.` });
  c.text(32, 44, 'contributions', { size: 22, weight: 700 });
  c.text(212, 44, 'last 12 months', { size: 13, cls: 's' });
  c.sampleTag();
  const pos = {}; let lastMonth = '';
  weeks.forEach((w, wi) => {
    const m = w[0] && w[0].date.slice(0, 7);
    if (w[0] && m !== lastMonth && w[0].date.slice(8) < '08') { c.text(x0 + wi * px, 86, new Date(w[0].date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }), { size: 11, cls: 's' }); }
    if (w[0]) lastMonth = m;
    w.forEach(d => {
      const lvl = d.count === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((d.count / max) * 4)));
      const x = x0 + wi * px, y = y0 + d.weekday * px; pos[d.date] = [x, y];
      c.rect(x, y, 14, 14, { cls: 'q' + lvl, rx: 2, anim: c.anim('pop', wi * 0.03, 0.4) });
    });
  });
  if (info.best.len > 0) {
    const run = days.slice(info.best.s, info.best.e + 1), step = Math.min(0.12, 3.5 / run.length);
    run.forEach((d, k) => { const [x, y] = pos[d.date]; c.rect(x, y, 14, 14, { cls: 'q4', rx: 2, extra: ` stroke="${c.t.text}" stroke-width="1.5"`, anim: c.anim('pop', 2.2 + k * step, 0.3) }); });
  }
  const range = (s, e) => (s > e ? '' : span(days[s].date, days[e].date));
  const blocks = [
    ['total contributions', fmtN(data.calendar.total), days.length ? span(days[0].date, days[days.length - 1].date) : ''],
    ['current streak', String(info.cur.len), info.cur.len ? range(info.cur.s, info.cur.e) : 'no active streak'],
    ['longest streak', String(info.best.len), info.best.len ? range(info.best.s, info.best.e) : ''],
  ];
  blocks.forEach(([lab, num, sub], i) => {
    const y = 100 + i * 46, d = 0.8 + i * 0.4;
    c.text(980, y, lab, { size: 12, cls: 's', anim: c.anim('rise', d) });
    c.text(980, y + 26, num, { size: 26, weight: 700, cls: 'a', anim: c.anim('rise', d + 0.1) });
    c.text(980 + num.length * 15.6 + 14, y + 26, sub, { size: 11, cls: 's', anim: c.anim('rise', d + 0.15) });
  });
  const ly = y0 + 7 * px + 18;
  c.text(x0, ly + 10, 'less', { size: 11, cls: 's' });
  [0, 1, 2, 3, 4].forEach(q => c.rect(x0 + 40 + q * 18, ly, 14, 14, { cls: 'q' + q, rx: 2 }));
  c.text(x0 + 40 + 5 * 18 + 6, ly + 10, 'more', { size: 11, cls: 's' });
  return c;
}

async function projectsHeading(theme) {
  const c = new Card(1280, 110, theme, { period: 12, label: 'Projects: ' + cfg.projectsSubtitle });
  c.text(32, 58, 'projects', { size: 32, weight: 700 });
  c.text(32, 88, cfg.projectsSubtitle, { size: 15, cls: 's' });
  const rnd = mulberry32(hashSeed('projects'));
  for (let i = 0; i < 24; i++) c.rect(1280 - 32 - 24 * 22 + i * 22, 38, 18, 18, { cls: 'q' + Math.min(4, Math.floor(rnd() * 5)), rx: 2, anim: c.anim('pop', 0.3 + i * 0.06, 0.4) });
  for (let i = 0; i < 24; i++) c.rect(1280 - 32 - 24 * 22 + i * 22, 62, 18, 18, { cls: 'q' + Math.min(4, Math.floor(rnd() * 3)), rx: 2, anim: c.anim('pop', 0.5 + i * 0.06, 0.4) });
  return c;
}

async function projectCard(theme, i) {
  const p = cfg.projects[i], c = new Card(630, 210, theme, { period: 10 + (i % 3), label: `${p.name}: ${p.description}` });
  c.text(32, 62, clip(p.name, 30), { size: 24, weight: 700 });
  const rnd = mulberry32(hashSeed(p.name));
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) c.rect(630 - 32 - 6 * 14 + k * 14, 30 + r * 14, 11, 11, { cls: 'q' + Math.floor(rnd() * 5), rx: 2, anim: c.anim('pop', 0.3 + (k + r) * 0.1, 0.4) });
  wrap(p.description, 62, 2).forEach((l, k) => c.text(32, 100 + k * 24, l, { size: 15, cls: 's', anim: c.anim('rise', 0.6 + k * 0.2) }));
  c.rect(32, 164, 14, 14, { cls: 'q3', rx: 2, anim: c.anim('pop', 1.2) });
  c.text(54, 176, p.language, { size: 14, anim: c.anim('rise', 1.3) });
  let x = 54 + p.language.length * 8.4 + 28;
  p.tags.forEach((t, k) => {
    const w = Math.round(t.length * 7.8 + 20);
    c.rect(x, 160, w, 24, { cls: 'ln', anim: c.anim('pop', 1.5 + k * 0.2) });
    c.text(x + w / 2, 177, t, { size: 13, cls: 's', anchor: 'middle', anim: c.anim('rise', 1.6 + k * 0.2) });
    x += w + 10;
  });
  return c;
}

async function linkCard(theme, i) {
  const l = cfg.links[i], c = new Card(300, 100, theme, { period: 10 + (i % 4), label: l.label });
  c.open(c.anim('rise', 0.2 + i * 0.15));
  drawIcon(c, l, 28, 30, 40);
  c.text(90, 58, l.label, { size: 20, weight: 700 });
  c.close();
  [0, 1, 2].forEach(k => c.rect(266, 24 + k * 20, 12, 12, { cls: 'q' + (k + 2), rx: 2, anim: c.anim('pop', 0.6 + i * 0.15 + k * 0.15, 0.4) }));
  return c;
}

async function footer(theme) {
  const c = new Card(1280, 200, theme, { period: 12, label: 'git push origin main. Everything up-to-date.' });
  c.text(32, 58, '$', { size: 22, weight: 700, cls: 'a', anim: c.anim('rise', 0.1) });
  c.text(58, 58, 'git push origin main', { size: 22, anim: c.anim('rise', 0.2) });
  for (let i = 0; i < 48; i++) c.rect(32 + i * 25, 90, 18, 18, { cls: i % 12 === 11 ? 'q4' : 'q3', rx: 2, anim: c.anim('pop', 0.8 + i * 0.05, 0.4) });
  c.text(32, 162, 'Everything up-to-date', { size: 22, weight: 700, cls: 'a', anim: c.anim('rise', 3.6) });
  return c;
}

// ---------- run ----------
const builders = { header, about, stack, stats, languages, streak, 'projects-heading': projectsHeading, footer };
cfg.projects.forEach((_, i) => { builders[`project-${i}`] = t => projectCard(t, i); });
cfg.links.forEach((_, i) => { builders[`link-${i}`] = t => linkCard(t, i); });

mkdirSync('profile/cards', { recursive: true });
let total = 0;
for (const theme of ['light', 'dark']) for (const [name, build] of Object.entries(builders)) {
  const svg = await (await build(theme)).svg();
  writeFileSync(`profile/cards/${name}-${theme}.svg`, svg);
  total += svg.length;
}
writeFileSync('README.md', buildReadme(cfg));
console.log(`Wrote ${Object.keys(builders).length * 2} cards (${(total / 1024).toFixed(0)} KB) and README.md`);
