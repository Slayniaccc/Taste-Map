# Taste Map

A star chart of 7,006 anime and 2,402 manga. Pick a few you love and it joins them into a constellation, then suggests what to try next and says why.

![Taste Map](screenshots/taste-map.png)

## Run it

Needs Node 22.13 or later.

    npm run setup
    npm run build
    npm start            # http://127.0.0.1:4599

Add `#manga` to the address for the manga page.

## What it does

- Suggests shows from what fans of your favourites also liked, learned from 238,492 people. Shows too new for that, and all manga, are matched by theme. Shows that aren't out yet are never suggested.
- Import a MyAnimeList export file, an AniList username, or a pasted list of titles. AniList usernames only work on your own copy.
- "Add a friend" compares tastes and suggests shows for a watch party. A friend code is text that holds someone's favourites; nothing is stored online.
- Filters, a surprise slider, and which chapter to read after the anime.
- Covers are drawn from each show's themes. Real AniList covers are an option, off by default, on your own copy only.

## How good are the suggestions?

Tested on 668 people whose ratings weren't used to learn from or to choose settings. It saw ten of each person's favourites and suggested ten more. "Liked" means the person had already rated the show above their own middle score, so a good show they haven't seen counts as a miss.

| Suggestions | Liked, out of 10 | Different shows it suggested |
|---|---|---|
| Random | 0.15 | 2,958 |
| Matching themes only | 2.11 | 401 |
| Before, with ratings up to 2016 | 2.82 | 394 |
| Most popular shows | 3.25 | 17 |
| **Now, with ratings up to 2025** | **3.79** | 430 |

About one place in ten goes to a show from 2025 or later that the ratings don't know yet, matched by theme. Those can't score in this test, so the real figure may be higher. The manga page has no ratings behind it and matches by theme alone.

## Working on the data

- `web/tools/read-from.json` says which chapter follows each anime season, for 58 series, with its source guides. 29 of the 67 stopping points were in two or more guides.
- **To update the ratings:** run `web/tools/taste-map-kaggle-notebook.ipynb` on Kaggle, then from `web` run `python3 tools/import-links.py taste-map-links.npz 2025`, which needs numpy. It makes `public/liked.json`, plus two groups of people who were kept out of the learning. Try settings on `tune-ratings.csv`, and use `test-ratings.csv` for the final score only: `npx tsx tools/evaluate.ts test-ratings.csv public/liked.json`.
- `web/tools/evaluate.ts` scores suggestions on real ratings: from `web`, run `npx tsx tools/evaluate.ts ratings.csv`. The ratings file isn't included. It needs `user_id,anime_id,rating` columns with MyAnimeList IDs.
- `npm run import` downloads the anime dataset (60 MB) and rebuilds the catalogue. `npm run import 3000` keeps fewer shows. To get a newer week, delete `web/data/anime-offline-database.json` first.
- `npm run describe you@example.com 500` adds short plot summaries from Wikipedia to 500 shows that have none. Then run `npm run import` and `npm run build`. It has only been tried against stand-in servers.
- `web/tools/blurbs.json` holds 1,042 written descriptions by AniList ID. Add yours there, then run `npm run import`, `npm run import:manga` and `npm run build`.
- `npm run import:manga` rebuilds the manga list. Run it after `npm run import`. It takes every anime tagged as based on a comic, adds creators, start years and wording from `web/tools/manga-facts.json`, then adds 184 comics from `web/tools/manga-extra.json`.
- `npm run build:static` makes `web/dist-static`, a copy with no server or share links. Put it on any static host. `_headers` holds the security headers for Netlify or Cloudflare Pages; other hosts need them set by hand.
- For browser tests: `npm run build:test`, `npm start`, then `python3 web/browser.py` in another terminal. Restart `npm start` between runs, because the tests use up the limit on new share links.

## Known gaps

- Manga creators, start years and descriptions were written from general knowledge and not checked against a source. 692 of the 2,402 name a creator, and 741 have a written description. The rest get an automatic summary.
- Manga entries that came from an anime use the anime's themes, so a few may fit the show better than the comic.
- The live AniList import and Wikipedia summaries were tested with stand-in servers only.

## Data and credit

Anime data comes from [anime-offline-database](https://github.com/cedya77/anime-offline-database), week 2026-50, under the Open Database License 1.0. It continues the original by [manami-project](https://github.com/manami-project/anime-offline-database), which was archived in July 2026. `catalogue.json`, `manga.json`, `base-map.json` and `manga-map.json` are adapted from it, so they stay under the same licence. Keep the credit line in the app.

"Fans also liked" comes from the [User Animelist Dataset](https://www.kaggle.com/datasets/ramazanturann/user-animelist-dataset) by Ramazan Turan, under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). `web/public/liked.json` holds totals worked out from it, with nothing about any one person. Keep the credit in the app, and don't use it to make money.

Chapter stopping points come from the fan guides listed at the top of `read-from.json`. Guides can disagree by a chapter or so.

Summaries added by `npm run describe` are shortened from Wikipedia, under CC BY-SA 4.0. The card links to each article and the licence; keep those links.
