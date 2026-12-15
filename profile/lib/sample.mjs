import { mulberry32 } from './svg.mjs';

const iso = d => d.toISOString().slice(0, 10);

// Deterministic placeholder data. Cards that use it carry a "Sample data" label.
export function sampleData(now = new Date()) {
  const rnd = mulberry32(7);
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = new Date(end);
  start.setUTCDate(end.getUTCDate() - end.getUTCDay() - 52 * 7);
  const weeks = [];
  let total = 0;
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start);
      dt.setUTCDate(start.getUTCDate() + w * 7 + d);
      if (dt > end) break;
      const r = rnd();
      let count = r < 0.4 ? 0 : r < 0.72 ? 1 + Math.floor(rnd() * 3) : r < 0.92 ? 3 + Math.floor(rnd() * 5) : 8 + Math.floor(rnd() * 8);
      if (w >= 28 && w <= 31) count = Math.max(1, count);
      total += count;
      days.push({ date: iso(dt), count, weekday: d });
    }
    weeks.push(days);
  }
  return {
    sample: true,
    user: { login: 'sample', name: 'Sample', followers: 14 },
    totals: { commits: 412, pullRequests: 37, issues: 12, stars: 58, repos: 21 },
    calendar: { total, weeks },
    languages: [
      { name: 'SystemVerilog', size: 38 }, { name: 'C++', size: 27 }, { name: 'Python', size: 20 },
      { name: 'Java', size: 9 }, { name: 'Other', size: 6 },
    ],
  };
}
