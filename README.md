# PLAY

Free, open source games people made with AI, playable in the browser at [play.com.ai](https://play.com.ai).

Each game runs from its maker's own address inside a frame on the site. Nothing is copied or re-hosted, and every game belongs to the person who made it.

## Add your game

[Open a submission](https://github.com/hmncompany/play/issues/new?template=submit-game.yml). A game is listed when:

1. It runs in the browser with nothing to install and no account.
2. It was built with AI, and you say so or the repo shows it.
3. Its repo is public on GitHub with an open source licence.
4. It is your own game, not a copy of someone else's.
5. It is fit for a general audience.
6. It starts and can be played.

## Take your game down

[Ask for a removal](https://github.com/hmncompany/play/issues/new?template=remove-game.yml). No reason is needed.

## How the site works

`games.json` is the catalogue. `node scripts/build.mjs` turns it into a static site in `dist/`, and pushing to `main` deploys it. There are no dependencies to install; it needs Node 24.

```bash
pnpm preview   # build, then serve on http://localhost:4173
pnpm check     # confirm every game is still open source and online (needs the gh CLI)
```

`CLAUDE.md` has the listing rules in full and how the catalogue is kept up.

## The games

The games are not part of this repo; each has its own licence in its own repo. Screenshots show the makers' games and remain theirs.
