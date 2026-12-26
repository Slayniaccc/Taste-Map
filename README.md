# Taste Map

A star chart of 6,970 anime and 2,396 manga. Pick a few you love and it joins them into a constellation, then suggests what to try next and says why.

Try it at https://taste-map-five.vercel.app. That copy has no share links.

![Taste Map](screenshots/taste-map.png)

## Run it

Needs Node 22.13 or later.

    npm run setup
    npm run build
    npm start            # http://127.0.0.1:4599

Add `#manga` to the address for the manga page.

## What it does

- Suggests shows from what fans of your favourites also liked, learned from 238,492 people. Shows too new for that, and all manga, are matched by theme. Shows that aren't out yet are never suggested, and a later part such as Boruto only once you have the first series.
- "Not for me" takes a show away for good, and holds back shows that are closer to it in theme than to any favourite.
- Finds a route between any two shows, such as Haikyuu!! to Berserk. Each stop is something fans of the one before also like. It's Dijkstra's shortest path over the same links, in `web/src/route.ts`. Manga goes by theme.
- Makes a taste card: a picture of your constellation, what you mostly like and your rarest pick, drawn in the browser.
- "Play the years" fills the anime chart from the 1960s to now. Drag to stop at any year. Manga doesn't have it, because most manga in the data have no start year.
- Import a MyAnimeList export file, an AniList username, or a pasted list of titles. AniList usernames only work on your own copy.
- "Add a friend" compares tastes and suggests shows for a watch party. A friend code is text that holds someone's favourites; nothing is stored online.
- Filters, a surprise slider, and which chapter to read after the anime.
- Each theme match names a firm theme, one that at least two of the dataset's tags agree on, that fewer than a fifth of titles have. A weak match isn't shown.
- Shows each title's real cover, from AniList. It asks about the titles on screen and the ones a tap could bring next, so most covers are found before you need them. Your browser remembers where each one is for a month, and the app keeps none of the pictures. A cover drawn from the title's themes shows when a real one takes over half a second, where AniList has none, or everywhere if you switch "Real covers" off.

## How good are the suggestions?

Tested on 664 people whose ratings weren't used to learn from or to choose settings. It saw ten of each person's favourites and suggested ten more. "Liked" means the person had already rated the show above their own middle score, so a good show they haven't seen counts as a miss.

| Suggestions | Liked, out of 10 | Different shows it suggested |
|---|---|---|
| Random | 0.13 | 2,981 |
| Matching themes only | 2.12 | 408 |
| Before, with ratings up to 2016 | 2.82 | 394 |
| Most popular shows | 3.29 | 16 |
| **Now, with ratings up to 2025** | **3.78** | 427 |

About one place in ten goes to a show from 2025 or later that the ratings don't know yet, matched by theme. Those can't score in this test, so the real figure may be higher. The manga page has no ratings behind it and matches by theme alone.

"Not for me" doesn't make the next list measurably better. When people turned down the suggestions they'd rated below their middle score, the next ten scored 1.80 with it and 1.81 without it. Those lists score low because the best matches were already used up. Steering harder, or by the ratings, scored worse, so it's kept gentle.

## Working on the data

- `web/tools/read-from.json` says which chapter follows each anime season, for 58 series, with its source guides. 29 of the 67 stopping points were in two or more guides.
- **To update the ratings:** run `web/tools/taste-map-kaggle-notebook.ipynb` on Kaggle, then from `web` run `python3 tools/import-links.py taste-map-links.npz 2025`, which needs numpy. It makes `public/liked.json`, plus two groups of people who were kept out of the learning. Try settings on `tune-ratings.csv`, and use `test-ratings.csv` for the final score only: `npx tsx tools/evaluate.ts test-ratings.csv public/liked.json`. Add `next` to the end to score "Not for me" too.
- `web/tools/evaluate.ts` scores suggestions on real ratings: from `web`, run `npx tsx tools/evaluate.ts ratings.csv`. The ratings file isn't included. It needs `user_id,anime_id,rating` columns with MyAnimeList IDs.
- `npm run import` downloads the anime dataset (60 MB) and rebuilds the catalogue. `npm run import 3000` keeps fewer shows. To get a newer week, delete `web/data/anime-offline-database.json` first.
- `npm run describe you@example.com 500` adds short plot summaries from Wikipedia to 500 shows that have none. Then run `npm run import` and `npm run build`. It has only been tried against stand-in servers.
- `web/tools/blurbs.json` holds 1,035 written descriptions by AniList ID. Add yours there, then run `npm run import`, `npm run import:manga` and `npm run build`.
- `npm run import:manga` rebuilds the manga list. Run it after `npm run import`. It takes every anime tagged as based on a comic, adds creators, start years and wording from `web/tools/manga-facts.json`, then adds 184 comics from `web/tools/manga-extra.json`.
- `npm run build:static` makes `web/dist-static`, a copy with no server or share links. Put it on any static host. `_headers` holds the security headers for Netlify or Cloudflare Pages; other hosts need them set by hand.
- Each push to `main` builds that copy and publishes it to GitHub Pages, through `.github/workflows/pages.yml`. In the repository's Pages settings, the source must be GitHub Actions.
- Vercel also builds that copy on each push to `main`, as set in `web/vercel.json`, and sends the same security headers as `_headers`. The Vercel project's Root Directory must be `web`, or Vercel turns the files in `api/` into broken functions.
- For browser tests: `npm run build:test`, `npm start`, then `python3 web/browser.py` in another terminal. Restart `npm start` between runs, because the tests use up the limit on new share links.

## Known gaps

- Manga creators, start years and descriptions were written from general knowledge and not checked against a source. 692 of the 2,396 name a creator, and 740 have a written description. The rest get an automatic summary.
- Manga entries that came from an anime use the anime's themes, so a few may fit the show better than the comic.
- The live AniList import and Wikipedia summaries were tested with stand-in servers only.
- A theme is firm when at least two of a title's tags name it. A title with fewer than two firm themes counts its first three as firm, so some stray themes still count there.
- Series whose parts start with different words are joined by hand, by AniList ID, in `web/tools/import-anime.ts`. Only the 1,000 best-known titles were checked, so less-known series can still be split.
- The drawn covers were checked by hand for the 100 best-known titles on each page only.
- Manga covers are looked up by title, so one shows only when AniList has that exact name.
- AniList allows 30 requests a minute for now, down from 90. Past that, the drawn covers show for a minute. Guesses about what comes next stop at 12 requests a minute, to leave room for what's on screen.
- GitHub Pages doesn't let a site set its own headers, so the copy there runs without the security headers in `_headers`.

## Data and credit

Anime data comes from [anime-offline-database](https://github.com/cedya77/anime-offline-database), week 2026-50, under the Open Database License 1.0. It continues the original by [manami-project](https://github.com/manami-project/anime-offline-database), which was archived in July 2026. `catalogue.json`, `manga.json`, `base-map.json` and `manga-map.json` are adapted from it, so they stay under the same licence. Keep the credit line in the app.

"Fans also liked" comes from the [User Animelist Dataset](https://www.kaggle.com/datasets/ramazanturann/user-animelist-dataset) by Ramazan Turan, under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). `web/public/liked.json` holds totals worked out from it, with nothing about any one person. Keep the credit in the app, and don't use it to make money.

Covers belong to their publishers. They load from [AniList](https://anilist.co) while a title is on screen, and none are in this repository. AniList is free for non-commercial use, as its [terms](https://docs.anilist.co/guide/terms-of-use) say, so keep its credit in the app.

Chapter stopping points come from the fan guides listed at the top of `read-from.json`. Guides can disagree by a chapter or so.

Summaries added by `npm run describe` are shortened from Wikipedia, under CC BY-SA 4.0. The card links to each article and the licence; keep those links.
