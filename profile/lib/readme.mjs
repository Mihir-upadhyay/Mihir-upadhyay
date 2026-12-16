import { esc } from './svg.mjs';

// mode: 'picture' (light/dark switch for GitHub) | 'light' | 'dark' (used by the preview page)
export function buildReadme(cfg, { mode = 'picture', src = (n, t) => `profile/cards/${n}-${t}.svg`, practice = true } = {}) {
  const img = (name, alt, width) => mode === 'picture'
    ? `<picture><source media="(prefers-color-scheme: dark)" srcset="${src(name, 'dark')}"><img alt="${esc(alt)}" src="${src(name, 'light')}" width="${width}"></picture>`
    : `<img alt="${esc(alt)}" src="${src(name, mode)}" width="${width}">`;
  const link = (href, inner) => `<a href="${esc(href)}">${inner}</a>`;
  const out = [];
  out.push(img('header', `${cfg.name}: ${cfg.role}. ${cfg.location}.`, '100%'));
  out.push(img('about', 'git log of what I am working on, newest first: ' + cfg.about.map(a => `${a.message} (${a.when})`).join('; '), '100%'));
  out.push(img('stack', 'Tech stack: ' + cfg.stack.map(s => s.name).join(', '), '100%'));
  out.push(img('stats', 'GitHub stats as towers of blocks: commits, pull requests, issues, stars and repositories', '49%') + ' ' +
           img('languages', 'Most used languages, shown as a 10 by 10 grid where each square is 1 percent', '49%'));
  out.push(img('streak', 'Contribution graph for the last year with the longest streak highlighted, plus total contributions, current streak and longest streak', '100%'));
  if (practice && cfg.practiceRepo) {
    const u = cfg.username, r = cfg.practiceRepo;
    const raw = t => `https://raw.githubusercontent.com/${u}/${r}/main/stats/progress-${t}.svg`;
    const alt = 'Daily RTL practice log: problems solved on HDLBits and Logicode, streaks and a heatmap';
    const inner = mode === 'picture'
      ? `<picture><source media="(prefers-color-scheme: dark)" srcset="${raw('dark')}"><img alt="${alt}" src="${raw('light')}" width="100%"></picture>`
      : `<img alt="${alt}" src="${raw(mode)}" width="100%">`;
    out.push(link(`https://github.com/${u}/${r}`, inner));
  }
  out.push(img('projects-heading', 'Projects: ' + cfg.projectsSubtitle, '100%'));
  const pc = cfg.projects.map((p, i) => link(p.url, img(`project-${i}`, `${p.name}: ${p.description} Language: ${p.language}. Tags: ${p.tags.join(', ')}.`, '49%')));
  for (let i = 0; i < pc.length; i += 2) out.push(pc.slice(i, i + 2).join(' '));
  out.push(cfg.links.map((l, i) => link(l.url, img(`link-${i}`, l.label, '23%'))).join(' '));
  out.push(img('footer', 'git push origin main. Everything up-to-date.', '100%'));
  return `<div align="center">\n\n${out.join('\n\n')}\n\n</div>\n`;
}
