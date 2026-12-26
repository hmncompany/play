// Gathers the evidence the routine decides on, into scouted/: new games found
// on GitHub, games people submitted, and how the listed games are doing.
// Runs on GitHub's machines (.github/workflows/scout.yml), because it loads
// strangers' pages. It decides nothing and changes nothing in the catalogue.
// Usage: CHROME=... node scripts/scout.mjs [previous scout.json]
//   MOST=30 caps how many new games are loaded.
import { readFile, writeFile, mkdir, rm, copyFile, access } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const most = Number(process.env.MOST ?? 30);
const home = 'hmncompany/play';
const out = 'scouted';
const day = 86_400_000;
const lookAgainAfter = 60 * day;
const readJson = async (file, fallback) => JSON.parse(await readFile(file, 'utf8').catch(() => fallback));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const listed = await readJson('games.json');
const reviewed = await readJson('reviewed.json', '{}');
const before = process.argv[2] ? await readJson(process.argv[2], '{}') : {};

async function api(path, params = {}) {
  const fields = Object.entries(params).flatMap(([k, v]) => ['-f', `${k}=${v}`]);
  const { stdout } = await run('gh', ['api', '-X', 'GET', path, ...fields], { maxBuffer: 50_000_000 });
  return JSON.parse(stdout);
}
const quietly = (promise, fallback) => promise.catch(() => fallback);
// check.mjs and shots.mjs exit 1 when any game fails, which is a finding here.
const script = (name, ...args) =>
  run('node', [`scripts/${name}.mjs`, ...args], { maxBuffer: 50_000_000 }).then((r) => r.stdout, (e) => {
    if (e.code !== 1 || !e.stdout) throw e;
    return e.stdout;
  });

const since = (days) => new Date(Date.now() - days * day).toISOString().slice(0, 10);
const searches = [
  'topic:vibe-coding game', 'topic:vibecoding game', 'topic:vibe-coded game', 'topic:vibecoded game',
  'topic:vibejam', 'topic:ai-generated topic:game', 'topic:claude-code topic:game',
  'vibe coded game', 'game built with claude', 'game made with claude code', 'game built with cursor',
  'game made with codex', 'game made with gemini', 'threejs game claude',
];
// Lists of games made with AI that link to the source code.
const lists = ['VibeFin/awesome-opus-5.5-games', 'lappemic/awesome-ai-built-games'];
const notAPlayPage = /^https?:\/\/(www\.)?(github\.com|npmjs\.com|pypi\.org|play\.google\.com|apps\.apple\.com|store\.steampowered\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|linkedin\.com|discord\.)/i;
const gameWords = /\bgames?\b|arcade|puzzle|platformer|shooter|racing|roguelike|\brpg\b|tower.defen[cs]e|simulator/i;

const notAGame = /\bengine\b|\bskills\b|agent skill|\bplugin\b|\btemplates?\b|framework|toolkit|\bkit\b|boilerplate|generator|awesome|curated|directory|\bmcp\b|\bstudio\b/i;

function playAddress(repo) {
  const own = repo.homepage?.trim();
  if (own && /^https?:\/\//i.test(own) && !notAPlayPage.test(own)) return own.replace(/^http:/i, 'https:');
  return repo.has_pages ? `https://${repo.owner.login.toLowerCase()}.github.io/${repo.name}/` : null;
}

async function find() {
  const known = new Set(listed.map((g) => g.repo.toLowerCase()));
  for (const [repo, note] of Object.entries(reviewed)) {
    if (Date.now() - Date.parse(note.slice(0, 10)) < lookAgainAfter) known.add(repo.toLowerCase());
  }
  const wanted = (repo) => {
    const about = [repo.name, repo.description].join(' ');
    const licence = repo.license?.spdx_id;
    return !repo.fork && !repo.archived && licence && licence !== 'NOASSERTION'
      && !known.has(repo.full_name.toLowerCase()) && !notAGame.test(about) && playAddress(repo);
  };
  const fromLists = new Map();
  for (const list of lists) {
    const { content } = await quietly(api(`repos/${list}/readme`), { content: '' });
    const links = Buffer.from(content, 'base64').toString('utf8').matchAll(/github\.com\/([\w.-]+\/[\w.-]+)/g);
    for (const name of new Set([...links].map((m) => m[1].replace(/\.git$/, '')))) {
      const repo = await quietly(api(`repos/${name}`), null);
      if (repo && wanted(repo)) fromLists.set(repo.full_name, repo);
    }
  }
  const byStars = new Map();
  const byNewest = new Map();
  for (const words of searches) {
    for (const [query, sort, into] of [
      [`${words} created:>${since(120)}`, 'stars', byStars],
      [`${words} created:>${since(14)}`, 'updated', byNewest],
    ]) {
      const { items } = await quietly(api('search/repositories', { q: query, sort, per_page: 100 }), { items: [] });
      for (const repo of items) {
        const about = [repo.name, repo.description, ...(repo.topics ?? [])].join(' ');
        if (wanted(repo) && gameWords.test(about)) into.set(repo.full_name, repo);
      }
      // GitHub allows 30 searches a minute.
      await sleep(2200);
    }
  }
  const stars = [...byStars.values()].sort((a, b) => b.stargazers_count - a.stargazers_count);
  const newest = [...byNewest.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const listedElsewhere = [...fromLists.values()];
  const mixed = new Map();
  for (let i = 0; i < Math.max(listedElsewhere.length, stars.length, newest.length); i += 1) {
    for (const repo of [listedElsewhere[i], stars[i], newest[i]]) if (repo) mixed.set(repo.full_name, repo);
  }
  console.log(`Found ${mixed.size} repos worth a look, ${fromLists.size} of them from lists`);
  return [...mixed.values()];
}

// GitHub's issue forms write each answer under a "### Label" heading.
async function submitted() {
  const issues = await api(`repos/${home}/issues`, { labels: 'submission', state: 'open', per_page: 30 });
  return issues.filter((i) => !i.pull_request).map((issue) => {
    const body = issue.body ?? '';
    const repo = /github\.com\/([\w.-]+\/[\w.-]+)/i.exec(body)?.[1].replace(/\.git$/, '');
    const address = [...body.matchAll(/https:\/\/[^\s)>\]"'<]+/g)].map((m) => m[0]).find((u) => !notAPlayPage.test(u));
    return { issue: issue.number, by: issue.user.login, body: body.slice(0, 3000), repo, playUrl: address };
  });
}

const aiFiles = /^(claude|agents|gemini)\.md$|^\.(claude|cursor|cursorrules|windsurfrules)$|prompt/i;
const aiAuthor = /co-authored-by:.*\b(claude|cursor|copilot|codex|gemini|devin|aider)\b.*/gi;

async function evidence(repo) {
  const [readme, files, commits] = await Promise.all([
    quietly(api(`repos/${repo}/readme`), null),
    quietly(api(`repos/${repo}/contents`), []),
    quietly(api(`repos/${repo}/commits`, { per_page: 60 }), []),
  ]);
  const authors = commits.flatMap((c) => c.commit.message.match(aiAuthor) ?? []);
  return {
    readme: readme?.content ? Buffer.from(readme.content, 'base64').toString('utf8').slice(0, 6000) : '',
    files: files.map((f) => f.name),
    aiFiles: files.map((f) => f.name).filter((n) => aiFiles.test(n)),
    aiCommitAuthors: [...new Set(authors)].slice(0, 5),
  };
}

const answers = (url) =>
  fetch(url, { signal: AbortSignal.timeout(15000) }).then(
    (r) => r.ok && /text\/html/.test(r.headers.get('content-type') ?? ''),
    () => false,
  );
const slugOf = (repo) => repo.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

await rm(out, { recursive: true, force: true });
await mkdir(`${out}/shots/480`, { recursive: true });

// How the listed games are doing.
await writeFile(`${out}/listed.json`, JSON.stringify(listed));
const report = await script('check', `${out}/listed.json`, '--write');
const rechecked = await readJson(`${out}/listed.json`);
await rm(`${out}/listed.json`);
const failing = {};
for (const [, slug, problems] of report.matchAll(/^FAIL (\S+) \([^)]*\): (.*)$/gm)) {
  failing[slug] = { problems, runs: (before.failing?.[slug]?.runs ?? 0) + 1 };
}
const embedNow = Object.fromEntries(
  rechecked.filter((g, i) => g.embed !== listed[i].embed).map((g) => [g.slug, g.embed]),
);

// Candidates: everything submitted, then the most promising finds.
const candidates = [];
for (const s of await submitted()) {
  candidates.push({ ...s, slug: `issue-${s.issue}`, ...(s.repo ? await evidence(s.repo) : {}) });
}
let taken = 0;
for (const repo of await find()) {
  if (taken >= most) break;
  const playUrl = playAddress(repo);
  if (!(await answers(playUrl))) continue;
  taken += 1;
  candidates.push({
    slug: slugOf(repo.full_name), repo: repo.full_name, playUrl, about: repo.description,
    topics: repo.topics, stars: repo.stargazers_count, created: repo.created_at.slice(0, 10),
    ...(await evidence(repo.full_name)),
  });
}

const loadable = candidates.filter((c) => c.repo && c.playUrl);
const file = `${out}/loadable.json`;
await writeFile(file, JSON.stringify(loadable.map(({ slug, repo, playUrl }) => ({ slug, repo, playUrl }))));
if (loadable.length) {
  const checks = await script('check', file, '--write');
  const facts = new Map((await readJson(file)).map((g) => [g.slug, g]));
  const drawn = await script('shots', file, '--all', '--play');
  const shots = new Map(drawn.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)).map((r) => [r.slug, r]));
  await run('node', ['scripts/thumbs.mjs']);
  for (const c of loadable) {
    c.check = new RegExp(`^FAIL ${c.slug} \\([^)]*\\): (.*)$`, 'm').exec(checks)?.[1] ?? 'pass';
    c.license = facts.get(c.slug).license;
    c.embed = facts.get(c.slug).embed;
    c.page = shots.get(c.slug);
    c.pictures = [];
    for (const name of [`${c.slug}.webp`, `${c.slug}-play.webp`]) {
      if (!(await access(`public/shots/${name}`).then(() => true, () => false))) continue;
      await copyFile(`public/shots/${name}`, `${out}/shots/${name}`);
      await copyFile(`public/shots/480/${name}`, `${out}/shots/480/${name}`);
      c.pictures.push(name);
    }
  }
}
await rm(file);

const scouted = { at: new Date().toISOString(), listedChecked: listed.length, failing, embedNow, candidates };
await writeFile(`${out}/scout.json`, JSON.stringify(scouted, null, 2) + '\n');
console.log(`${candidates.length} candidates, ${Object.keys(failing).length} listed games failing`);
