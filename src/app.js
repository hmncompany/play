const screen = document.querySelector('[data-screen]');
const start = screen?.querySelector('[data-start]');
const stop = document.querySelector('[data-stop]');
const fullscreen = document.querySelector('[data-fullscreen]');
const stage = screen?.parentElement;
// Shown only while a game is in the frame: Stop, Full screen and the game's own address.
const whilePlaying = document.querySelectorAll('[data-playing]');
const showPlaying = (on) => whilePlaying.forEach((el) => (el.hidden = !on || (el === fullscreen && !document.fullscreenEnabled)));

function stopGame() {
  if (document.fullscreenElement) document.exitFullscreen();
  screen.querySelector('iframe')?.remove();
  screen.querySelector('.screen-loading')?.remove();
  screen.classList.remove('is-playing', 'is-loaded');
  showPlaying(false);
}

start?.addEventListener('click', (event) => {
  event.preventDefault();
  const frame = document.createElement('iframe');
  frame.src = screen.dataset.src;
  frame.title = screen.dataset.title;
  // The sandbox stops a game from navigating this page away (never add
  // allow-top-navigation); allow-same-origin is the game's own origin, which
  // it needs for saves and assets. The rest are things games use: dialogs,
  // links that open properly, save-file downloads, copy to clipboard, tilt.
  frame.setAttribute(
    'sandbox',
    'allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals allow-downloads',
  );
  frame.allow =
    'fullscreen; gamepad; autoplay; clipboard-write; accelerometer; gyroscope; xr-spatial-tracking; screen-wake-lock';
  const loading = document.createElement('p');
  loading.className = 'screen-loading';
  loading.setAttribute('role', 'status');
  loading.textContent = `Loading ${screen.dataset.title}…`;
  // The dimmed poster stays until the game has loaded, not a black box.
  frame.addEventListener('load', () => {
    screen.classList.add('is-loaded');
    loading.remove();
  });
  screen.classList.add('is-playing');
  screen.append(loading, frame);
  showPlaying(true);
  frame.focus({ preventScroll: true });
  // On a phone the playing screen is taller and its controls can end up below the fold.
  const box = stage.getBoundingClientRect();
  if (box.bottom > innerHeight || box.top < 0) stage.scrollIntoView({ block: box.height > innerHeight ? 'start' : 'nearest' });
});

// Play looks like a button, so Space works on it as it does on one.
start?.addEventListener('keydown', (event) => {
  if (event.key !== ' ') return;
  event.preventDefault();
  start.click();
});

stop?.addEventListener('click', () => {
  stopGame();
  start.focus();
});

fullscreen?.addEventListener('click', () => {
  // The bar goes full screen with the game, so Exit and Stop stay in reach.
  // Some browsers refuse (an iPhone, a frame that forbids it); the game still plays.
  (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen()).catch(() => {});
});
document.addEventListener('fullscreenchange', () => {
  if (!fullscreen) return;
  // BEHAVIOR: a full screen request that lands after Stop is undone, or the
  // page is left full screen with no game and no Exit button.
  if (document.fullscreenElement && !screen.classList.contains('is-playing')) return void document.exitFullscreen();
  fullscreen.lastElementChild.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  // The press on the button took focus out of the game; keys go back to it.
  screen.querySelector('iframe')?.focus();
});

const paths = JSON.parse(document.getElementById('game-paths')?.textContent ?? '[]');
document.querySelector('[data-random]')?.addEventListener('click', (event) => {
  const others = paths.filter((p) => p !== location.pathname && p !== screen?.dataset.path);
  if (!others.length) return;
  event.preventDefault();
  location.href = others[Math.floor(Math.random() * others.length)];
});

// "Play something" on the home page picks a game that runs in the frame and
// opens its page with #play, which starts it there.
document.querySelector('[data-play-any]')?.addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  const inFrame = JSON.parse(document.getElementById('frame-paths')?.textContent ?? '[]');
  if (!inFrame.length) return;
  event.preventDefault();
  location.href = `${inFrame[Math.floor(Math.random() * inFrame.length)]}#play`;
});
if (location.hash === '#play' && start) {
  // Dropped from the address, so a copied link or a reload shows the page at rest.
  history.replaceState(null, '', location.pathname + location.search);
  start.click();
}

const grid = document.querySelector('[data-grid]');
if (grid) {
  const search = document.querySelector('[data-search]');
  const chips = [...document.querySelectorAll('[data-chip]')];
  const row = chips[0].parentElement;
  row.addEventListener('scroll', () => row.classList.toggle('is-scrolled', row.scrollLeft > 0), { passive: true });
  const empty = document.querySelector('[data-empty]');
  const count = document.querySelector('[data-count]');
  let genre = '';

  const apply = () => {
    // Folded the same way as data-text in build.mjs.
    const words = search.value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const tile of grid.children) {
      const match =
        (!genre || tile.dataset.genre === genre) && words.every((w) => tile.dataset.text.includes(w));
      tile.hidden = !match;
      if (match) shown += 1;
    }
    empty.hidden = shown > 0;
    count.textContent = !genre && !words.length ? '' : shown === 1 ? '1 game shown' : `${shown} games shown`;
  };

  const pick = (value, remember = true) => {
    genre = value;
    if (remember) {
      const url = new URL(location.href);
      if (genre) url.searchParams.set('kind', genre);
      else url.searchParams.delete('kind');
      history.replaceState(null, '', url);
    }
    for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.chip === genre));
    apply();
  };

  search.addEventListener('input', apply);
  for (const chip of chips) chip.addEventListener('click', () => pick(chip.dataset.chip));
  document.querySelector('[data-reset]').addEventListener('click', () => {
    search.value = '';
    pick('');
    search.focus();
  });

  // Game pages link here with ?kind=<genre>.
  const asked = new URLSearchParams(location.search).get('kind')?.toLowerCase();
  const known = chips.find((c) => c.dataset.chip && c.dataset.chip.toLowerCase() === asked);
  if (known) {
    pick(known.dataset.chip, false);
    // The address named a kind, so the reader came for the list, not the top of the page.
    document.getElementById('games').scrollIntoView();
  }
}

// The rows that scroll sideways get an arrow at each end that has more to show.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
for (const frame of document.querySelectorAll('[data-reel]')) {
  const row = frame.querySelector('.reel');
  const steps = [...frame.querySelectorAll('[data-step]')];
  const update = () => {
    const end = row.scrollWidth - row.clientWidth;
    for (const step of steps) step.hidden = step.dataset.step < 0 ? row.scrollLeft < 8 : row.scrollLeft > end - 8;
  };
  for (const step of steps) {
    step.addEventListener('click', () =>
      row.scrollBy({ left: step.dataset.step * row.clientWidth * 0.8, behavior: calm.matches ? 'auto' : 'smooth' }),
    );
  }
  row.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
}

// The browser leaves a link that is partly in view where it is; the keyboard
// brings all of it into its row, clear of the faded edges. Only the row moves:
// scrollIntoView would also cut short the page's own scroll to the link.
for (const row of document.querySelectorAll('.reel, .ticker')) {
  row.addEventListener('focusin', (event) => {
    if (!event.target.matches(':focus-visible')) return;
    const edge = parseFloat(getComputedStyle(row).scrollPaddingLeft);
    const box = row.getBoundingClientRect();
    const link = event.target.getBoundingClientRect();
    row.scrollLeft += Math.min(0, link.left - box.left - edge) || Math.max(0, link.right - box.right + edge);
  });
}

// Put the moving row of titles back when focus leaves, or it runs on out of place.
const ticker = document.querySelector('.ticker');
ticker?.addEventListener('focusout', () => ticker.scrollTo(0, 0));

// The window cuts the wall off, and focus on a tile that is out of sight
// shows nothing. Tab stops only on tiles at least half in view; the rest stay
// links, for a pointer and a screen reader, and every game is in "All games".
const hero = document.querySelector('.hero');
if (hero) {
  const links = [...hero.querySelectorAll('.wall a')];
  const trim = () => {
    const box = hero.getBoundingClientRect();
    const right = Math.min(box.right, document.documentElement.clientWidth);
    for (const link of links) {
      const tile = link.getBoundingClientRect();
      const seen = Math.max(0, Math.min(tile.right, right) - tile.left) * Math.max(0, Math.min(tile.bottom, box.bottom) - tile.top);
      if (seen * 2 >= tile.width * tile.height && seen > 0) link.removeAttribute('tabindex');
      else link.tabIndex = -1;
    }
  };
  addEventListener('resize', trim);
  trim();
}

// A row of games by tool is one Tab stop, and the arrow keys walk along it,
// so the four rows do not stand as thirty stops before the rest of the page.
for (const row of document.querySelectorAll('.made-row .reel')) {
  const links = [...row.querySelectorAll('a')];
  links.slice(1).forEach((link) => (link.tabIndex = -1));
  row.addEventListener('keydown', (event) => {
    const at = links.indexOf(document.activeElement);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: links.length - 1 }[event.key];
    if (at < 0 || to === undefined || !links[to]) return;
    event.preventDefault();
    links[at].tabIndex = -1;
    links[to].removeAttribute('tabindex');
    links[to].focus();
  });
}
