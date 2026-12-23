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

// Storage can be switched off in a browser; then nothing is remembered.
const store = {
  get: (key) => { try { return sessionStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { sessionStorage.setItem(key, value); } catch {} },
};

// A touch screen with nothing that hovers: most likely no mouse or keyboard.
// The stylesheet asks the same for .for-touch and .for-mouse.
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;

// "Play something" and "Surprise me" pick from the same games (home.json), and
// not the one on this page or the one picked last. The link's own #play stays.
const LAST = 'last-pick';
for (const link of document.querySelectorAll('[data-random]')) {
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    const openers = JSON.parse(document.getElementById('openers').textContent);
    const suited = openers.filter((game) => !(touch && game.needsComputer));
    const others = suited.filter(({ path }) => path !== location.pathname && path !== store.get(LAST));
    if (!others.length) return;
    event.preventDefault();
    const { path } = others[Math.floor(Math.random() * others.length)];
    store.set(LAST, path);
    location.href = path + link.hash;
  });
}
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
  const byTouch = document.querySelector('[data-by-touch]');
  let genre = '';
  let touchOnly = false;

  if (touch) grid.append(...[...grid.children].sort((a, b) => a.dataset.touchOrder - b.dataset.touchOrder));

  const apply = () => {
    // Folded the same way as data-text in build.mjs.
    const words = search.value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const tile of grid.children) {
      const match =
        (!genre || tile.dataset.genre === genre) && !(touchOnly && 'needsComputer' in tile.dataset) && words.every((w) => tile.dataset.text.includes(w));
      tile.hidden = !match;
      if (match) shown += 1;
    }
    empty.hidden = shown > 0;
    count.textContent = !genre && !touchOnly && !words.length ? '' : shown === 1 ? '1 game shown' : `${shown} games shown`;
  };

  // The address holds the kind and the search, so a link or Back brings the same list.
  const remember = () => {
    const url = new URL(location.href);
    for (const [key, value] of [['kind', genre], ['q', search.value.trim()]]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    history.replaceState(null, '', url);
  };

  const pick = (value) => {
    genre = value;
    for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.chip === genre));
    apply();
  };
  const pickTouchOnly = (on) => {
    touchOnly = on;
    byTouch.setAttribute('aria-pressed', String(on));
    apply();
  };

  search.addEventListener('input', apply);
  search.addEventListener('change', remember);
  for (const chip of chips) chip.addEventListener('click', () => { pick(chip.dataset.chip); remember(); });
  byTouch.addEventListener('click', () => pickTouchOnly(!touchOnly));
  document.querySelector('[data-reset]').addEventListener('click', () => {
    search.value = '';
    pickTouchOnly(false);
    pick('');
    remember();
    search.focus();
  });

  // Other pages link here with ?kind=<genre>, and the home page with ?q=<tool>.
  const params = new URLSearchParams(location.search);
  const asked = params.get('kind')?.toLowerCase();
  const known = chips.find((c) => c.dataset.chip && c.dataset.chip.toLowerCase() === asked);
  search.value = params.get('q') ?? '';
  if (known || search.value) {
    pick(known?.dataset.chip ?? '');
    // The address named what to list, so the reader came for the list, not the top of the page.
    document.getElementById('games').scrollIntoView({ behavior: 'instant' });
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
for (const row of document.querySelectorAll('.reel')) {
  row.addEventListener('focusin', (event) => {
    if (!event.target.matches(':focus-visible')) return;
    const edge = parseFloat(getComputedStyle(row).scrollPaddingLeft);
    const box = row.getBoundingClientRect();
    const link = event.target.getBoundingClientRect();
    row.scrollLeft += Math.min(0, link.left - box.left - edge) || Math.max(0, link.right - box.right + edge);
  });
}

// The window cuts the wall off, and focus on a tile that is out of sight
// shows nothing. Tab stops only on tiles at least half in view; the rest stay
// links, for a pointer and a screen reader, and every game is in "All games".
// A tile's name keeps to the part that shows, or stays hidden if that is a strip.
const hero = document.querySelector('.hero');
if (hero) {
  const links = [...hero.querySelectorAll('.wall a')];
  const trim = () => {
    const box = hero.getBoundingClientRect();
    const right = Math.min(box.right, document.documentElement.clientWidth);
    for (const link of links) {
      const tile = link.getBoundingClientRect();
      const width = Math.max(0, Math.min(tile.right, right) - tile.left);
      const height = Math.max(0, Math.min(tile.bottom, box.bottom) - tile.top);
      const name = link.lastElementChild;
      link.style.setProperty('--cut-right', `${tile.width - width}px`);
      link.style.setProperty('--cut-bottom', `${tile.height - height}px`);
      // A name shows whole or not at all.
      const words = name.firstElementChild;
      const whole = words.scrollWidth <= words.clientWidth && words.scrollHeight <= words.clientHeight + 1;
      link.classList.toggle('is-cut', !whole || height < name.offsetHeight + 8);
      if (width * height * 2 >= tile.width * tile.height && width * height > 0) link.removeAttribute('tabindex');
      else link.tabIndex = -1;
    }
  };
  addEventListener('resize', trim);
  trim();
  document.fonts.ready.then(trim);
}
