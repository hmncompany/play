// Checks every game in a catalogue file: the repo is public with an open source
// licence, the play address answers, and it may be shown in a frame.
// Usage: node scripts/check.mjs [file] [--write]
//   --write saves the licence and embed flag it found back into the file.
// Exits 1 if any game fails. Needs the gh CLI (GH_TOKEN in CI).
import { readFile, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const args = process.argv.slice(2);
const save = args.includes('--write');
const file = args.find((a) => !a.startsWith('--')) ?? 'games.json';
const games = JSON.parse(await readFile(file, 'utf8'));

// BEHAVIOR: only GitHub's own 404 means a repo is gone. Any other failure
// (rate limit, network) is retried, then reported as unreachable, so the
// routine never takes a game down over a bad minute at GitHub.
async function repoFacts(repo, triesLeft = 3) {
  try {
    const { stdout } = await run('gh', ['api', `repos/${repo}`]);
    const r = JSON.parse(stdout);
    return { license: r.license?.spdx_id ?? null, archived: r.archived, private: r.private };
  } catch (error) {
    if (/HTTP 404/.test(error.stderr ?? '')) return { missing: true };
    if (triesLeft > 1) {
      await new Promise((done) => setTimeout(done, 5000));
      return repoFacts(repo, triesLeft - 1);
    }
    return { unreachable: true };
  }
}

function framingAllowed(headers) {
  if (headers.get('x-frame-options')) return false;
  const csp = headers.get('content-security-policy') ?? '';
  const ancestors = /frame-ancestors([^;]*)/i.exec(csp)?.[1];
  return !ancestors || /(^|\s)(\*|https:)(\s|$)/.test(ancestors);
}

async function pageFacts(url) {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; play-catalogue-check)' },
    });
    return { ok: res.ok, status: res.status, embed: framingAllowed(res.headers) };
  } catch (error) {
    return { ok: false, status: error.name };
  }
}

async function check(game) {
  const problems = [];
  const [repo, page] = await Promise.all([repoFacts(game.repo), pageFacts(game.playUrl)]);
  if (repo.unreachable) problems.push('could not reach GitHub, try again');
  else if (repo.missing || repo.private) problems.push('repo is missing or private');
  else if (!repo.license || repo.license === 'NOASSERTION') problems.push('no open source licence');
  if (!page.ok) problems.push(`play address answered ${page.status}`);
  if (save && !problems.length) {
    game.license = repo.license;
    game.embed = page.embed;
  }
  return { game, problems };
}

const results = [];
for (let i = 0; i < games.length; i += 8) {
  results.push(...(await Promise.all(games.slice(i, i + 8).map(check))));
}

const failed = results.filter((r) => r.problems.length);
for (const { game, problems } of failed) console.log(`FAIL ${game.slug} (${game.repo}): ${problems.join('; ')}`);
console.log(`${results.length - failed.length} of ${results.length} games pass`);
if (save) await writeFile(file, JSON.stringify(games, null, 2) + '\n');
process.exit(failed.length ? 1 : 0);
