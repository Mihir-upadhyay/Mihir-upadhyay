import subsetFont from 'subset-font';
import { readFileSync } from 'node:fs';

export const THEMES = {
  light: { card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A', sq: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'] },
  dark: { card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B', sq: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'] },
};

const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = a => '#' + a.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
// 5 palette stops -> 7 shades, 0 = empty ... 6 = full
export function shades7(sq) {
  return [...Array(7)].map((_, i) => {
    const p = (i / 6) * 4, a = Math.floor(p), b = Math.min(4, a + 1), f = p - a;
    const A = hex2rgb(sq[a]), B = hex2rgb(sq[b]);
    return rgb2hex(A.map((v, k) => v + (B[k] - v) * f));
  });
}
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashSeed(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

const FONT_DIR = new URL('../../node_modules/@fontsource/jetbrains-mono/files/', import.meta.url);
const fontFile = w => readFileSync(new URL(`jetbrains-mono-latin-${w}-normal.woff2`, FONT_DIR));

const FROM = { pop: 'opacity:0;transform:scale(0)', flip: 'opacity:0;transform:scaleX(0)', drop: 'opacity:0;transform:translateY(-40px)', rise: 'opacity:0;transform:translateY(10px)', grow: 'opacity:1;transform:scaleY(0)', fade: 'opacity:0' };
const TO = { pop: 'opacity:1;transform:scale(1)', flip: 'opacity:1;transform:scaleX(1)', drop: 'opacity:1;transform:translateY(0)', rise: 'opacity:1;transform:translateY(0)', grow: 'opacity:1;transform:scaleY(1)', fade: 'opacity:1' };

// One keyframe set per (type, delay): build at its delay, hold, then every element clears together at 88-94%.
function kfCss(key, { type, d, dur }, P) {
  const s = (d / P) * 100, e = Math.min(s + (dur / P) * 100, 86);
  const f = n => n.toFixed(2) + '%';
  const mid = type === 'pop' ? `${f(s + (e - s) * 0.6)}{opacity:1;transform:scale(1.25)}` : '';
  return `@keyframes ${key}{0%,${f(s)}{${FROM[type]}}${mid}${f(e)},88%{${TO[type]}}94%,100%{${FROM[type]}}}.${key}{animation-name:${key}}`;
}

export class Card {
  constructor(w, h, theme, { period = 12, label = '', sample = false } = {}) {
    Object.assign(this, { w, h, theme, period, label, sample });
    this.t = THEMES[theme];
    this.sh = shades7(this.t.sq);
    this.body = []; this.defs = []; this.kf = new Map();
    this.chars = new Set(); this.weights = new Set([400]);
    this.css = ''; this.motion = '';
  }
  anim(type, d = 0, dur = 0.6) {
    d = Math.min(Math.max(d, 0), this.period * 0.6);
    const q = Math.round(d * 20), key = `k${type}${q}_${Math.round(dur * 10)}`;
    if (!this.kf.has(key)) this.kf.set(key, { type, d: q / 20, dur });
    return `an ${key}`;
  }
  rect(x, y, w, h, { cls = '', rx = 0, anim = '', extra = '' } = {}) {
    this.body.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''} class="${[cls, anim].filter(Boolean).join(' ')}"${extra}/>`);
  }
  text(x, y, str, { size = 14, weight = 400, cls = 't', anchor = 'start', anim = '' } = {}) {
    for (const ch of String(str)) this.chars.add(ch);
    this.weights.add(weight);
    this.body.push(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" class="${[cls, anim].filter(Boolean).join(' ')}">${esc(str)}</text>`);
  }
  path(d, { cls = '', anim = '', transform = '', extra = '' } = {}) {
    this.body.push(`<path d="${d}"${transform ? ` transform="${transform}"` : ''} class="${[cls, anim].filter(Boolean).join(' ')}"${extra}/>`);
  }
  open(anim = '', extra = '') { this.body.push(`<g class="${anim}"${extra}>`); }
  close() { this.body.push('</g>'); }
  raw(s) { this.body.push(s); }
  sampleTag() {
    if (!this.sample) return;
    this.rect(this.w - 128, 18, 104, 22, { cls: 'ln' });
    this.text(this.w - 76, 33, 'Sample data', { size: 11, cls: 's', anchor: 'middle' });
  }
  async svg() {
    const text = [...this.chars].join('') || ' ';
    const faces = [];
    for (const w of this.weights) {
      const buf = await subsetFont(fontFile(w), text, { targetFormat: 'woff2' });
      faces.push(`@font-face{font-family:'JBM';font-weight:${w};src:url(data:font/woff2;base64,${Buffer.from(buf).toString('base64')}) format('woff2')}`);
    }
    const t = this.t;
    const base = `text{font-family:'JBM',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}` +
      `.bg{fill:${t.card};stroke:${t.border};stroke-width:2}.t{fill:${t.text}}.s{fill:${t.sub}}.a{fill:${t.sq[3]}}` +
      `.ln{fill:none;stroke:${t.border};stroke-width:1.5}.ts{fill:none;stroke:${t.text};stroke-linecap:square;stroke-linejoin:miter}` +
      t.sq.map((v, i) => `.q${i}{fill:${v}}`).join('') + `.sw{opacity:0}` +
      `.an{transform-box:fill-box;transform-origin:50% 50%}.top{transform-origin:50% 0}`;
    const kfs = [...this.kf].map(([k, v]) => kfCss(k, v, this.period)).join('');
    const motion = `@media (prefers-reduced-motion:no-preference){.an{animation-duration:${this.period}s;animation-iteration-count:infinite;animation-timing-function:ease-out}${kfs}${this.motion}}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(this.label)}"><title>${esc(this.label)}</title>` +
      `<style>${faces.join('')}${base}${this.css}${motion}</style>${this.defs.length ? `<defs>${this.defs.join('')}</defs>` : ''}` +
      `<rect class="bg" x="1" y="1" width="${this.w - 2}" height="${this.h - 2}" rx="4"/>${this.body.join('')}</svg>`;
  }
}
