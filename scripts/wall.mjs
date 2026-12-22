// The wall of screenshots on the home page, drawn as three maps: one per
// window width. Each two-letter code is a game; the block of cells it fills is
// its tile, and `..` is ink kept clear for PLAY and the Play something button.
// A map's last column runs off the right edge of the window and its last rows
// off the bottom.

export const codes = {
  sr: 'salmon-run', sw: 'sky-whale', br: 'bay-ride',
  pk: 'pocketling', gx: 'gridx', pt: 'papertrails', cg: 'casa-de-gemas',
  ks: 'keyboard-skies', nd: 'neon-drift-86', sh: 'snack-hole', ic: 'isocity',
  tq: 'thanes-quest', ck: 'coinkeep', pa: 'press-it-all', ll: 'the-last-lantern',
  vc: 'vibe-chess', if: 'ink-flight', st: 'strada', sc: 'summer-cycle',
  ke: 'do-not-feed-the-kea', ff: 'fjord-flight', cw: 'cinderwatch', pw: 'petalwake',
  td: 'tidewater', cl: 'somewhere-in-the-clouds', sf: 'summer-festival',
  pp: 'pip-and-pigment', gb: 'glass-break', cr: 'coast-run', p2: 'pocketling-2',
  is: 'island', sp: 'storm-passage', ca: 'cayley', gg: 'garden-of-games',
  cs: 'cold-smoke', yp: 'yarn-planet', pu: 'pusula-arena', au: 'aurelia-isle-of-light',
  vr: 'valley-ride',
};

// The three tiles that may load the full 960px screenshot, and that always show their name.
export const large = ['sr', 'sw', 'br'];

// Which part of a picture to keep when its tile crops it (CSS object-position).
export const focus = { pk: '100% 50%', sw: '20% 50%', br: '0% 50%', ke: '80% 60%', ll: '50% 80%', cr: '25% 60%', ks: '50% 60%' };

// `head: true` means the first row is the short one level with the site links.
export const maps = {
  // 62rem and wider: PLAY is seven columns by two rows, the words five by two.
  wide: {
    head: true,
    rows: `
      .. .. .. .. .. .. .. sr sr sr sr pk pk
      .. .. .. .. .. .. .. sr sr sr sr pk pk
      .. .. .. .. .. .. .. sr sr sr sr gx pt
      .. .. .. .. .. cg cg ks ks sw sw sw ic
      .. .. .. .. .. cg cg nd sh sw sw sw tq
      br br br br ck ll ll ll vc st st ke ke
      br br br br pa ll ll ll if sc sc ke ke
      br br br br ff ff cw pw pw sc sc td td
      cl cl sf pp ff ff gb pw pw cr cr p2 is
      cl cl sp sp ca gg cs yp pu cr cr au vr`,
  },
  // 36rem to 62rem: PLAY is six columns by two rows, the words five by three.
  mid: {
    head: true,
    rows: `
      .. .. .. .. .. .. sr sr sr
      .. .. .. .. .. .. sr sr sr
      .. .. .. .. .. .. sr sr sr
      .. .. .. .. .. cg cg pk gx
      .. .. .. .. .. cg cg ks ks
      .. .. .. .. .. nd sh pt ic
      br br br br ck sw sw sw tq
      br br br br pa sw sw sw vc
      br br br br ll ll ll ke ke
      st st sc sc ll ll ll ke ke
      ff ff sc sc cw pw pw td td
      ff ff if gb sf pw pw cr cr
      cl cl sp sp pp ca is cr cr`,
  },
  // A phone: the wall sits under PLAY and the button.
  small: {
    head: false,
    rows: `
      sr sr sr pk pk
      sr sr sr pk pk
      ck cg cg sw sw
      nd cg cg sw sw
      br br br ks gx
      br br br ll ll
      sh pa vc ll ll
      sc sc ke ke tq`,
  },
};

// Turns a map into { code: { area, row, edge } }, where `area` is a CSS
// grid-area, `row` the first row (from 0) and `edge` whether the tile reaches
// the column that runs off the window.
export function read(map) {
  const cells = map.rows.trim().split('\n').map((line) => line.trim().split(/\s+/));
  const width = cells[0].length;
  const boxes = {};
  cells.forEach((line, r) => {
    if (line.length !== width) throw new Error(`Wall map row ${r + 1} has ${line.length} cells, not ${width}`);
    line.forEach((code, c) => {
      if (code === '..') return;
      const b = (boxes[code] ??= { r1: r, c1: c, r2: r, c2: c, n: 0 });
      b.r2 = Math.max(b.r2, r); b.c1 = Math.min(b.c1, c); b.c2 = Math.max(b.c2, c); b.n += 1;
    });
  });
  const tiles = {};
  for (const [code, b] of Object.entries(boxes)) {
    if (b.n !== (b.r2 - b.r1 + 1) * (b.c2 - b.c1 + 1)) throw new Error(`Wall tile ${code} is not one rectangle`);
    tiles[code] = {
      area: `${b.r1 + 1} / ${b.c1 + 1} / ${b.r2 + 2} / ${b.c2 + 2}`,
      row: b.r1,
      span: b.c2 - b.c1 + 1,
      edge: b.c2 === width - 1,
    };
  }
  return tiles;
}
