// Builds the static site into dist/ from games.json. No dependencies.
import { readFile, writeFile, mkdir, cp, rm, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { codes, large, focus, maps, read } from './wall.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const site = JSON.parse(await readFile(path.join(root, 'site.json'), 'utf8'));
const games = JSON.parse(await readFile(path.join(root, 'games.json'), 'utf8'));

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Satoshi has no Chinese or Japanese glyphs; saying which language a title is
// in lets the browser pick the right fallback face and a screen reader the right voice.
const lang = (s) => (/[\u3040-\u30ff]/.test(s) ? ' lang="ja"' : /\p{Script=Han}/u.test(s) ? ' lang="zh"' : '');

const exists = (p) => access(p).then(() => true, () => false);

// Search ignores case and accents, so "coupe" finds "Coupé". app.js folds what
// is typed the same way.
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

games.forEach((game, i) => {
  game.owner = game.repo.split('/')[0];
  game.path = `/g/${game.slug}/`;
  // A game pack is a page listing several games. In the frame it is a page
  // scrolling inside a page, so it opens in a new tab like a game that
  // refuses framing. check.mjs --write owns `embed`, so this is not stored there.
  game.inFrame = game.embed && game.genre !== 'Game packs';
  // Where "Surprise me" goes without the page script: another game,
  // different on every page.
  const other = (i * 37 + 11) % games.length;
  game.surprise = games[other === i ? (i + 1) % games.length : other];
});
for (const game of games) {
  const has = (dir) => exists(path.join(root, 'public', dir, `${game.slug}.webp`));
  game.shot = (await has('shots')) ? `/shots/${game.slug}.webp` : null;
  game.thumb = (await has('shots/480')) ? `/shots/480/${game.slug}.webp` : null;
}

const kinds = [...new Set(games.map((g) => g.genre))]
  .sort()
  .map((name) => ({ name, count: games.filter((g) => g.genre === name).length }));

const submitButton = '<a class="btn btn-outline" href="/submit/">Submit a game</a>';

// Each letter is its own box, so the stylesheet can space the pairs by eye
// and, on the home page, land them one by one.
const logo = `<a class="lockup" href="/" aria-label="${esc(site.name)}, home"><span aria-hidden="true">${[...site.name].map((c) => `<span>${c}</span>`).join('')}</span></a>`;
const masthead = `<h1 class="masthead">${logo}</h1>`;

// Drawn for the screen's bar: 16 units square, in the text colour.
const icon = (shapes) => `<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">${shapes}</svg>`;
const icons = {
  random: icon('<path fill-rule="evenodd" d="M4 1h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3zm1.2 2.9a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM8 6.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm2.8 2.8a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z"/>'),
  next: icon('<path d="M2 2.6v10.8a.6.6 0 0 0 .92.5L10.5 8.5v4.9h2.5V2.6h-2.5v4.9L2.92 2.1A.6.6 0 0 0 2 2.6z"/>'),
  stop: icon('<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/>'),
  out: icon('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M6.5 3H3v10h10V9.5M9.5 2.5h4v4M13.5 2.5 8 8"/>'),
  fullscreen: icon('<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/>'),
};

function page({ title, description, pathname, image = '/share.png', body, home = false, index = true }) {
  const url = site.origin + pathname;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${index ? `<link rel="canonical" href="${esc(url)}">` : '<meta name="robots" content="noindex">'}
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:type" content="website">
${image ? `<meta property="og:image" content="${esc(site.origin + image)}">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="theme-color" content="#121212">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/Satoshi-Variable.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
<script>document.documentElement.classList.add('js')</script>
</head>
<body${home ? ' class="home"' : ''}>
<a class="skip" href="#main">Skip to the page</a>${home ? '\n<a class="skip" href="#games">Skip to all games</a>' : ''}
<header class="top">
  ${home ? '' : logo}
  <div class="top-links">
    <nav aria-label="Site">
      <a href="/#games">All games</a>
      <a href="/about/">About</a>
    </nav>
    ${submitButton}
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <p>Every game belongs to the person who made it and is shared under its own open source licence. This site only lists them and shows them in a frame.</p>
  <ul>
    <li><a href="/submit/">Submit a game</a></li>
    <li><a href="/about/">How games get listed, and who owns them</a></li>
  </ul>
  <a class="foot-by" href="https://human.com.ai" rel="noopener">${esc(site.name)} is made by <img src="/human-logo.svg" alt="Human" width="455" height="90" loading="lazy"></a>
</footer>
<script type="application/json" id="game-paths">${JSON.stringify(games.map((g) => g.path))}</script>${home ? `
<script type="application/json" id="frame-paths">${JSON.stringify(games.filter((g) => g.inFrame).map((g) => g.path))}</script>` : ''}
<script type="module" src="/app.js"></script>
<script async src="https://scripts.simpleanalyticscdn.com/latest.js"></script>
<noscript><img src="https://queue.simpleanalyticscdn.com/noscript.gif" alt="" referrerpolicy="no-referrer-when-downgrade"></noscript>
</body>
</html>
`;
}

const kindHref = (name) => `/?kind=${encodeURIComponent(name)}#games`;
const kindLink = (game) => kindHref(game.genre);

function facts(game) {
  const rows = [
    ['Maker', `<a href="https://github.com/${esc(game.owner)}" rel="noopener">${esc(game.owner)}</a>`],
    ['Made with', esc(game.madeWith || 'AI, tool not named')],
    ['Kind', `<a href="${kindLink(game)}">${esc(game.genre)}</a>`],
    ['Licence', esc(game.license)],
    ['Source', `<a href="https://github.com/${esc(game.repo)}" rel="noopener">${esc(game.repo)}</a>`],
    ['Runs from', `<a href="${esc(game.playUrl)}" target="_blank" rel="noopener">${esc(new URL(game.playUrl).host)}</a>`],
  ];
  return `<dl class="facts">
      ${rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('\n      ')}
    </dl>`;
}

function player(game) {
  const next = games[(games.indexOf(game) + 1) % games.length];
  const poster = game.shot
    ? `<img class="screen-poster" src="${game.shot}" alt="" width="960" height="600" fetchpriority="high">`
    : `<div class="screen-poster" aria-hidden="true"></div>`;
  // Play is a real link to the game, so it works without the page script;
  // app.js turns it into the player in the page.
  const start = game.inFrame
    ? `<a class="start" href="${esc(game.playUrl)}" rel="noopener" data-start aria-label="Play ${esc(game.title)}"><span class="start-pill">Play</span></a>`
    : `<a class="start" href="${esc(game.playUrl)}" target="_blank" rel="noopener" aria-label="Play ${esc(game.title)} in a new tab"><span class="start-pill">Play in a new tab</span></a>`;
  const notes = [game.needsKeyboard && 'Needs a keyboard', !game.inFrame && 'Opens in a new tab'].filter(Boolean);
  return `<section class="player">
  <div class="player-head">
    <h1 class="player-title"${lang(game.title)}>${esc(game.title)}</h1>
    <p class="player-line">${esc(game.description)}</p>
    ${notes.length ? `<ul class="player-notes">${notes.map((note) => `<li>${note}</li>`).join('')}</ul>` : ''}
  </div>
  <div class="stage">
    <div class="screen" data-screen data-src="${esc(game.playUrl)}" data-title="${esc(game.title)}" data-path="${game.path}">
      ${poster}
      ${start}
    </div>
    <div class="bar">
      <a href="${game.surprise.path}" data-random>${icons.random}Surprise me</a>
      <a href="${next.path}">${icons.next}Next game <span class="bar-next">${esc(next.title)}</span></a>
      ${game.inFrame ? `<button type="button" data-stop data-playing hidden>${icons.stop}Stop</button>
      <button type="button" data-fullscreen data-playing hidden>${icons.fullscreen}<span>Full screen</span></button>
      <a class="bar-out" href="${esc(game.playUrl)}" target="_blank" rel="noopener" data-playing hidden>${icons.out}Open in a new tab</a>` : ''}
    </div>
  </div>
  ${facts(game)}
</section>`;
}

// A picture is the 480px copy unless `sizes` says how wide it is drawn; then
// the browser may take the full screenshot where the slot is over 480px.
function picture(game, sizes) {
  if (!game.shot) return `<span class="tile-blank" aria-hidden="true">${esc(game.title)}</span>`;
  const srcset = sizes && game.thumb ? ` srcset="${game.thumb} 480w, ${game.shot} 960w" sizes="${sizes}"` : '';
  return `<img src="${game.thumb ?? game.shot}"${srcset} alt="" width="960" height="600" loading="lazy">`;
}

// `sizes` is for a tile drawn large (see picture). `filterable` is a tile of
// the catalogue, which the chips and the search show and hide.
function tile(game, { sizes, filterable = false } = {}) {
  // The tile shows the kind and one mark; the tool and the keyboard note are
  // on the game page, and stay in data-text so search finds them.
  const searchable = [game.title, game.description, game.owner, game.genre, game.madeWith, game.needsKeyboard && 'Needs a keyboard', !game.inFrame && 'Opens in a new tab'].filter(Boolean);
  return `<li class="tile"${filterable ? ` data-genre="${esc(game.genre)}" data-text="${esc(fold(searchable.join(' ')))}"` : ''}>
  <a href="${game.path}">
    <span class="tile-shot">${picture(game, sizes)}</span>
    <span class="tile-title"${lang(game.title)}>${esc(game.title)}</span>
    <span class="tile-line">${esc(game.description)}</span>
    <span class="tile-facts"><span>${esc(game.genre)}</span>${game.inFrame ? '' : '<span>New tab</span>'}</span>
  </a>
</li>`;
}

const tiles = (list, options) => list.map((game) => tile(game, options)).join('\n');
const chip = (label, value, count, pressed = false) =>
  `<button type="button" class="chip" aria-pressed="${pressed}" data-chip="${esc(value)}">${esc(label)}${count ? ` <span>${count}</span>` : ''}</button>`;

// The wall: every picture is a link to its game. A game that has left the
// catalogue gives its tile to the first game the wall does not already show.
const layouts = Object.entries(maps).map(([name, map]) => [name, read(map)]);
const spare = games.filter((g) => g.thumb && !Object.values(codes).includes(g.slug));
const onWall = Object.keys(layouts[0][1])
  .map((code) => ({ code, game: games.find((g) => g.slug === codes[code] && g.thumb) ?? spare.shift() }))
  .filter(({ game }) => game);
const wallTiles = onWall
  .map(({ code, game }) => {
    const placed = layouts.filter(([, tiles]) => tiles[code]);
    const big = large.includes(code);
    // Only what every width shows near the top loads at once; the rest waits
    // until it is on screen, and a tile a narrow window leaves out never loads there.
    const eager = placed.length === layouts.length && layouts[0][1][code].row < 6;
    // `named`: wide enough, in that map, to carry its name where nothing can hover.
    const classes = [big && 'wall-big', ...placed.flatMap(([name, tiles]) => [`in-${name}`, tiles[code].edge && !big && `edge-${name}`, tiles[code].span > 1 && !big && `named-${name}`])].filter(Boolean);
    const areas = placed.map(([name, tiles]) => `--${name}:${tiles[code].area}`).join(';');
    const span = (name) => layouts.find(([n]) => n === name)[1][code]?.span ?? 1;
    const srcset = big && game.shot ? ` srcset="${game.thumb} 480w, ${game.shot} 960w" sizes="(min-width: 62rem) ${Math.round(span('wide') * 8)}vw, (min-width: 36rem) ${Math.round(span('mid') * 11.8)}vw, ${Math.round(span('small') * 22.7)}vw"` : '';
    return `<li class="${classes.join(' ')}" style="${areas}"><a href="${game.path}"><img src="${game.thumb}"${srcset} alt="" width="480" height="300"${focus[code] ? ` style="object-position:${focus[code]}"` : ''}${eager ? (code === large[0] ? ' fetchpriority="high"' : '') : ' loading="lazy"'}><span class="wall-name"${lang(game.title)}>${esc(game.title)}</span></a></li>`;
  })
  .join('\n    ');

// Without the page script the button goes to one good game; with it, to any
// game that plays in the frame, and the game starts as the page opens.
const firstInFrame = games.find((g) => g.inFrame);
const hero = `<section class="hero">
  ${masthead}
  <div class="hero-say">
    <p class="lede voice"><span>Games people made with AI.</span> <span>Free to play, right here.</span></p>
    <p class="hero-go">
      <a class="start-pill" href="${firstInFrame.path}#play" data-play-any>Play something</a>
      <span class="hero-note">Picks one at random</span>
    </p>
  </div>
  <ul class="wall" aria-label="Some of the games">
    ${wallTiles}
  </ul>
</section>`;

// The home page under the wall. Every section is drawn from games.json
// alone: its order (best first), each game's kind, the tool its maker named.

// "All games" lists every game, so above it no game is shown in more than two
// places. The wall is a game's first place, and for its three large tiles the
// only one.
const most = 2;
const places = new Map(onWall.map(({ code, game }) => [game, large.includes(code) ? most : 1]));
const placed = (game) => places.get(game) ?? 0;
// Takes up to `count` of the list's games that still have a place left. With
// `fresh`, those not shown anywhere yet come before the rest.
function show(list, count, { fresh = false } = {}) {
  let open = list.filter((game) => placed(game) < most);
  if (fresh) open = [...open.filter((game) => !placed(game)), ...open.filter(placed)];
  const taken = open.slice(0, count);
  for (const game of taken) places.set(game, placed(game) + 1);
  return taken;
}

const chevron = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
// A row of tiles that scrolls sideways. Without the page script it is a plain
// scrolling row; app.js shows the two arrows, which are for a mouse only:
// Tab already walks the tiles and brings each into view.
const reel = (list, size, options) => `<div class="reel-frame reel-${size}" data-reel>
    <ul class="reel">
${tiles(list, options)}
    </ul>
    <button type="button" class="reel-step reel-back" data-step="-1" tabindex="-1" aria-hidden="true" hidden>${chevron('M10 3 5 8l5 5')}</button>
    <button type="button" class="reel-step reel-on" data-step="1" tabindex="-1" aria-hidden="true" hidden>${chevron('m6 3 5 5-5 5')}</button>
  </div>`;

// Like "Play something", it starts the game as the page opens.
const playPill = (game) => `<a class="play-pill" href="${game.path}#play">Play<span class="sr"> ${esc(game.title)}</span></a>`;

const byKind = (name) => games.filter((game) => game.genre === name);
// A section that draws its pictures large takes only games marked `poster`:
// the data cannot otherwise tell a game being played from its menu. The
// sections tied to one kind have the fewest to choose from, so they choose
// first; the rows by tool and the moving titles take what is left.
const posters = games.filter((game) => game.poster && game.shot);
const kindShots = kinds.map((kind) => {
  const ofKind = byKind(kind.name);
  const [game] = show(ofKind.filter((g) => posters.includes(g)), 1, { fresh: true });
  // A kind with no such game free still shows one of its own.
  return { ...kind, game: game ?? show(ofKind, 1, { fresh: true })[0] };
});
// A square cut from a 16:10 picture draws it 1.6 times as wide as the tile,
// which is what `sizes` must say for the row below.
const relaxing = show(byKind('Relaxing').filter((game) => posters.includes(game)), 6);
// The band's Play button says the game plays here, so it is one that does.
const playsHere = games.filter((game) => game.inFrame && game.shot);
const [feature] = [...show(playsHere.filter((game) => posters.includes(game)), 1, { fresh: true }), ...playsHere];
// The wall has no words, so the first row under it is large pictures with
// each game's sentence, in the catalogue's order, best first.
const starters = show(posters, 6);
// A pack's title names a page of games, not a game, so it is not among the titles.
const ticker = show(games.filter((game) => game.genre !== 'Game packs'), 12, { fresh: true });
// The four tools makers name most often, each exactly as the makers wrote it.
const tools = [...new Set(games.map((game) => game.madeWith).filter(Boolean))]
  .map((name) => ({ name, games: games.filter((game) => game.madeWith === name) }))
  .sort((a, b) => b.games.length - a.games.length)
  .slice(0, 4)
  .map((tool) => ({ name: tool.name, games: show(tool.games, 8) }));

const tickerList = (hidden) => `<ul${hidden ? ' aria-hidden="true"' : ''}>
${ticker.map((game) => `      <li><a class="voice" href="${game.path}"${hidden ? ' tabindex="-1"' : ''}${lang(game.title)}>${esc(game.title)}</a></li>`).join('\n')}
    </ul>`;

const homeSections = `<section class="shelf">
  <h2>Good ones to start with</h2>
  ${reel(starters, 'large', { sizes: '(min-width: 40rem) 30rem, 78vw' })}
</section>
<section class="shelf kinds">
  <h2>Or pick a kind</h2>
  <ul class="kinds-list" style="--rows: ${Math.ceil(kindShots.length / 2)}">
${kindShots.map((kind) => `    <li><a href="${kindHref(kind.name)}">
      <span class="kinds-name">${esc(kind.name)}</span>
      <span class="kinds-count">${kind.count}</span>
      ${kind.game ? `<span class="kinds-shot">${picture(kind.game)}<span${lang(kind.game.title)}>${esc(kind.game.title)}</span></span>` : ''}
    </a></li>`).join('\n')}
  </ul>
</section>
<section class="shelf feature">
  <a class="feature-shot" href="${feature.path}" tabindex="-1" aria-hidden="true">${picture(feature, '(min-width: 62rem) 60vw, 100vw')}</a>
  <div class="feature-text">
    <p class="feature-facts"><span>${esc(feature.genre)}</span>${feature.needsKeyboard ? '<span>Needs a keyboard</span>' : ''}</p>
    <h2${lang(feature.title)}><a href="${feature.path}">${esc(feature.title)}</a></h2>
    <p class="feature-line voice">${esc(feature.description)}</p>
    ${playPill(feature)}
  </div>
</section>
<section class="shelf made">
  <h2>What they were made with</h2>
  <p class="made-line voice">Where the maker named the tool they used.</p>
${tools.map((tool) => `  <div class="made-row">
    <h3>${esc(tool.name)}</h3>
    ${reel(tool.games, 'small')}
  </div>`).join('\n')}
</section>
<section class="ticker" aria-label="A few more games">
  <div class="ticker-track" style="--games: ${ticker.length}">
    ${tickerList(false)}
    ${tickerList(true)}
  </div>
</section>
${relaxing.length ? `<section class="shelf">
  <div class="shelf-head">
    <h2>Something relaxing</h2>
    <a href="${kindHref('Relaxing')}">See all in Relaxing</a>
  </div>
  ${reel(relaxing, 'square', { sizes: `(min-width: 40rem) ${Math.round(160 / relaxing.length)}vw, 112vw` })}
</section>` : ''}`;

const home = page({
  title: `${site.name}: free games people made with AI`,
  description: site.description,
  pathname: '/',
  home: true,
  body: `${hero}
${homeSections}
<section id="games" class="shelf">
  <h2>All games</h2>
  <div class="filters">
    <div class="chips" role="group" aria-label="Kind of game">
      ${chip('Everything', '', 0, true)}
      ${kinds.map((k) => chip(k.name, k.name, k.count)).join('\n      ')}
    </div>
    <label class="search">
      <span class="sr">Search games</span>
      <input type="search" placeholder="Search games" data-search autocomplete="off">
    </label>
  </div>
  <p class="count" role="status" data-count></p>
  <ul class="grid" data-grid>
${tiles(games, { filterable: true })}
  </ul>
  <div class="empty" data-empty hidden>
    <h3 class="voice">No game matches that.</h3>
    <p>Try a shorter search or another kind of game.</p>
    <button type="button" class="btn" data-reset>Show every game</button>
  </div>
</section>
<section class="invite">
  <div>
    <h2>Made a game with AI?</h2>
    <p class="voice">If it is open source and plays in a browser, it can be listed here.</p>
  </div>
  <a class="btn btn-large" href="/submit/">Submit a game</a>
</section>`,
});

function gamePage(game) {
  const sameKind = games.filter((g) => g.genre === game.genre && g !== game).slice(0, 4);
  return page({
    title: `${game.title} on ${site.name}`,
    description: game.description,
    pathname: game.path,
    image: game.shot,
    body: `${player(game)}
<section class="shelf">
  <div class="shelf-head">
    <h2>More of this kind</h2>
    <a href="${kindLink(game)}">See all in ${esc(game.genre)}</a>
  </div>
  <ul class="grid grid-wide">
${tiles(sameKind)}
  </ul>
</section>`,
  });
}

// The About and Submit pages: a heading, a lede in the serif, then titled sections.
function prose({ heading, lede, sections }) {
  return `<article class="prose">
  <h1>${heading}</h1>
  <p class="prose-lede voice">${lede}</p>
${sections.map(([title, html]) => `  <section>
    <h2>${title}</h2>
    <div>
      ${html}
    </div>
  </section>`).join('\n')}
</article>`;
}

const removeLink = (text) => `<a href="${esc(site.removeUrl)}" rel="noopener">${text}</a>`;

const about = page({
  title: `About ${site.name}`,
  description: `How ${site.name} chooses games, who owns them, and how to add or remove one.`,
  pathname: '/about/',
  body: prose({
    heading: 'About',
    lede: 'People are making a lot of games with AI and giving the code away. Most of them are hard to find. This is one place to play them.',
    sections: [
      ['What gets listed', `<p>A game is listed when it runs in the browser with nothing to install, its maker says it was built with AI, and its code is public under an open source licence. We leave out copies of well-known games and anything that borrows someone else's characters, art or music.</p>
      <p>The full list is on <a href="/submit/">Submit a game</a>.</p>`],
      ['Who owns the games', `<p>The people who made them. Each game page names its maker, its licence and its source code.</p>
      <p>The game itself loads from the maker's own address inside a frame, so they keep control of it and can change or remove it whenever they like.</p>`],
      ['Add or remove a game', `<p>To add a game, see <a href="/submit/">Submit a game</a>. If you made one of these games and want it taken down, ${removeLink('ask for it to be removed')}. Removals are done on request, no reason needed.</p>`],
    ],
  }),
});

// Keep the list in step with "What gets listed" in CLAUDE.md and with the
// submission form in .github/ISSUE_TEMPLATE/submit-game.yml.
const submit = page({
  title: `Submit a game to ${site.name}`,
  description: 'What a game needs to be listed, what happens after you submit it, and how to have one taken down.',
  pathname: '/submit/',
  body: prose({
    heading: 'Submit a game',
    lede: 'Made a game with AI and shared the code? List it here, where people can find it and play it.',
    sections: [
      ['What your game needs', `<ul>
        <li>It plays in a desktop browser from static files. Nobody needs an account, an API key, a wallet or a server of yours to play it.</li>
        <li>You built it with AI, and the repo says so, in the README or its topics.</li>
        <li>Its code is in a public GitHub repo with an open source licence that GitHub recognises. To add one, create a file named LICENSE in the repo on GitHub and pick from the licences it offers. MIT is a common choice.</li>
        <li>It is your own game. No copies of a named commercial game, and nothing that uses someone else's characters, art, music or trademarks.</li>
        <li>It is fit for a general audience. No adult content, no gambling with real money, no ads that cover the game, no requests for personal details, no crypto mining.</li>
        <li>It loads and you can start playing. We need to see a game or its start screen, not an error or an empty page.</li>
      </ul>
      <p>If your address does not allow the game to be shown inside another page, it can still be listed. It then opens in a new tab.</p>`],
      ['What happens next', `<p>We open your game in a browser and check it against that list, usually within a day.</p>
      <p>If it passes, it goes on the site and you get a reply on your submission with its address here. If it does not, the reply says which point it missed and what would fix it.</p>
      <p>The game stays yours and keeps running from your own address. We link your repo and name you as its maker.</p>
      <p class="prose-action"><a class="btn btn-large" href="${esc(site.submitUrl)}" rel="noopener">Submit your game</a> <span>Opens a form on GitHub. You need a GitHub account.</span></p>`],
      ['Take a game down', `<p>If you made a game that is listed here and want it gone, ${removeLink('ask for it to be removed')}. It is taken down on request, no reason needed.</p>`],
    ],
  }),
});

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(path.join(root, 'public'), dist, { recursive: true });
await cp(path.join(root, 'src'), dist, { recursive: true });

const write = async (pathname, html) => {
  const dir = path.join(dist, pathname);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), html);
};

await write('/', home);
await write('/about/', about);
await write('/submit/', submit);
await writeFile(
  path.join(dist, '404.html'),
  page({
    title: `Page not found on ${site.name}`,
    description: 'There is no page at this address.',
    pathname: '/404.html',
    index: false,
    body: `<article class="prose">
  <h1>Not here</h1>
  <p class="prose-lede voice">There is no page at this address. The game may have been taken down by its maker.</p>
  <p class="prose-action"><a class="btn btn-large" href="/#games">See all games</a> <a href="${games[1].path}" data-random>Surprise me</a></p>
</article>`,
  }),
);
await Promise.all(games.map((g) => write(g.path, gamePage(g))));

const urls = ['/', '/about/', '/submit/', ...games.map((g) => g.path)];
await writeFile(
  path.join(dist, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${site.origin}${u}</loc></url>`).join('\n')}\n</urlset>\n`,
);
await writeFile(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${site.origin}/sitemap.xml\n`);

console.log(`Built ${games.length} games into dist/ (${games.filter((g) => !g.shot).length} without a screenshot)`);
