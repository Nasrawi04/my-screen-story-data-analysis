# Data sources

| Source | Used for | Terms | Checked |
|---|---|---|---|
| [MyScreenFolio](https://myscreenfolio.com) | My own scores, categories and dates | My own account, exported while signed in. No other user's data, no private titles, no written notes | 2026-12-30 |
| [IMDb non-commercial datasets](https://developer.imdb.com/non-commercial-datasets/) | Ratings, votes, genres and running times | Personal and non-commercial use. No republishing the data. Credit line required | 2026-12-30 |
| [TMDB](https://www.themoviedb.org) | Posters | Non-commercial use with logo and notice. Never with machine learning. No storing beyond 6 months | 2026-12-30 |

## What is and isn't published
- **Published:** my scores, averages against IMDb for five titles or more, and each title's gap rounded to the nearest half point.
- **Never published:** IMDb's files, any title's exact IMDb score, my full list of matches to IMDb, and the Power BI file, because it contains IMDb scores.
- Posters load from TMDB when someone visits. `site/data/blur.json` holds 24 colours for each poster, shown while it loads. Rerun `src/blur.py` within 6 months or delete the file.
- There is no machine learning in this project.

## Gaps
- I joined in June 2026. Older titles were scored from memory and their dates are approximate.
- A film's first watch is its earliest viewing in my diary. A show's is the day I first finished it.
- For 21 titles only a rewatch was recorded. Their first date is left empty, and five periods come from memory: see `data/first_viewings.csv`.
- IMDb scores are from 29 December 2026, not from when I watched.
- One title has under 1,000 IMDb votes, so it isn't compared.
- 7 of 409 titles were matched by hand: see `data/manual_matches.csv`.
