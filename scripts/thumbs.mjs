// Makes the 480px-wide tile pictures in public/shots/480/ from the full
// screenshots in public/shots/. Needs ffmpeg. Skips any that are up to date.
// Usage: node scripts/thumbs.mjs
import { readdir, mkdir, stat } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const from = 'public/shots';
const to = `${from}/480`;
const modified = (p) => stat(p).then((s) => s.mtimeMs, () => 0);

await mkdir(to, { recursive: true });
let made = 0;
for (const name of (await readdir(from)).filter((n) => n.endsWith('.webp'))) {
  if ((await modified(`${to}/${name}`)) >= (await modified(`${from}/${name}`))) continue;
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${from}/${name}`, '-vf', 'scale=480:-2', '-quality', '72', `${to}/${name}`]);
  made += 1;
}
console.log(`Made ${made} tile pictures in ${to}/`);
