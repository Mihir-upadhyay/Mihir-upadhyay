// Reads public GitHub data for the configured user and saves profile/data/github.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const cfg = JSON.parse(readFileSync('profile/config.json', 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set, so nothing was fetched. The cards will use sample data.');
  process.exit(0);
}

const query = `query($login:String!){user(login:$login){login name followers{totalCount}
  pullRequests{totalCount} issues{totalCount}
  repositories(ownerAffiliations:OWNER,isFork:false,first:100,orderBy:{field:STARGAZERS,direction:DESC}){
    totalCount nodes{name stargazerCount languages(first:8,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}}}
  contributionsCollection{totalCommitContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount weekday}}}}}}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
  body: JSON.stringify({ query, variables: { login: cfg.username } }),
});
const json = await res.json();
if (!res.ok || json.errors || !json.data?.user) {
  console.error('GitHub API error:', JSON.stringify(json.errors || json).slice(0, 400));
  process.exit(1);
}
const u = json.data.user;
const langs = new Map();
for (const r of u.repositories.nodes) for (const e of r.languages.edges) {
  const cur = langs.get(e.node.name) || { name: e.node.name, color: e.node.color, size: 0 };
  cur.size += e.size; langs.set(e.node.name, cur);
}
const out = {
  sample: false,
  fetchedAt: new Date().toISOString(),
  user: { login: u.login, name: u.name, followers: u.followers.totalCount },
  totals: {
    commits: u.contributionsCollection.totalCommitContributions, // last 12 months
    pullRequests: u.pullRequests.totalCount, issues: u.issues.totalCount, // all time
    stars: u.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0),
    repos: u.repositories.totalCount,
  },
  calendar: {
    total: u.contributionsCollection.contributionCalendar.totalContributions,
    weeks: u.contributionsCollection.contributionCalendar.weeks.map(w => w.contributionDays.map(d => ({ date: d.date, count: d.contributionCount, weekday: d.weekday }))),
  },
  languages: [...langs.values()].sort((a, b) => b.size - a.size),
};
mkdirSync('profile/data', { recursive: true });
writeFileSync('profile/data/github.json', JSON.stringify(out, null, 2));
console.log(`Saved profile/data/github.json for ${u.login}: ${out.calendar.total} contributions, ${out.totals.repos} repos.`);
