// Validates every card: it must parse and rasterise, and must not break GitHub's image rules.
import sharp from 'sharp';
import { readdirSync, readFileSync } from 'node:fs';

const dir = 'profile/cards';
const files = readdirSync(dir).filter(f => f.endsWith('.svg')).sort();
let bad = 0;
for (const f of files) {
  const svg = readFileSync(`${dir}/${f}`, 'utf8');
  const problems = [];
  if (/<script|javascript:|on\w+="/i.test(svg)) problems.push('contains script');
  if (/(href|src)="https?:|url\(https?:|@import/i.test(svg)) problems.push('references an outside file');
  if (/:hover/.test(svg)) problems.push('uses hover');
  if (!/@font-face/.test(svg)) problems.push('no embedded font');
  try { const m = await sharp(Buffer.from(svg)).metadata(); if (!m.width) problems.push('no size'); }
  catch (e) { problems.push('invalid SVG: ' + e.message); }
  if (problems.length) { bad++; console.log(`FAIL ${f}: ${problems.join('; ')}`); }
  else console.log(`ok   ${f}  ${(svg.length / 1024).toFixed(0)} KB`);
}
console.log(bad ? `${bad} card(s) failed` : `All ${files.length} cards are valid.`);
process.exit(bad ? 1 : 0);
