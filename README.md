# My Screen Story

A data analysis project with SQL, statistics, Power BI and WebGL.

**What do I like, and how different is my taste from the IMDb crowd's?**

I scored 409 films and shows on [MyScreenFolio](https://myscreenfolio.com), the app I made with Narimaan, and compared each score with IMDb's.

1. **I'm kinder than the crowd, by 0.4 points.** I scored 76% of titles higher than they did.
2. **It looked like nostalgia, but it's mostly cartoons.** Titles I first saw by 2014 beat the crowd by 0.9. But 62 of those 74 are animated, and animation gets extra from me in every period. The other 12 score high too, but that's too few to be sure.
3. **I rewatch what I overrate.** The crowd scores my 40 rewatches the same as everything else, 7.1. I give them 8.1, and 7.4 to what I've seen once.
4. **I enjoy things more than I admire them.** For 91% of titles, my enjoyment score is higher than my average for story, writing, acting and the rest.

![Every poster on a strip of film](docs/site.jpg)

## The website
409 posters fly into place to show each finding. Then you can guess my scores or look up any title.

![The Batman and my other rewatches](docs/site-rewatch.jpg)

The posters are drawn with WebGL 2 and no library, in `site/reel.js`. Colours show straight away, small posters follow, then sharp ones.

## The dashboard
Five pages, plus one for any title you pick.

![Nostalgia or cartoons, in Power BI](docs/dashboard-nostalgia.jpg)

[All six pages and the 50 DAX formulas](dashboard/README.md). The Power BI file itself isn't here because it holds IMDb's scores.

## How it works
- **Matching:** `src/match.py` matches my titles to IMDb on name and year, then checks the running time. 402 matched that way and 7 by hand.
- **SQL:** `sql/01_tables.sql` builds a star schema. `sql/02_findings.sql` answers each question, with window functions for rankings and streaks.
- **Statistics:** the 0.4 gap has a 95% range of 0.3 to 0.5, from resampling the titles 4,000 times.

## Run it
You need your own MyScreenFolio export as `data/raw/my-library.json`, and IMDb's `title.basics.tsv.gz` and `title.ratings.tsv.gz` in `data/raw/imdb/`.

```bash
python -m venv .venv && .venv/bin/pip install -r requirements.txt
```
```bash
for f in match analyse blur; do .venv/bin/python src/$f.py; done
```
```bash
python -m http.server 8106 -d site
```

## Limits
- I choose what I watch, so I was always going to like most of it.
- I scored older titles from memory in 2026. A favourite from years ago may get a kinder score than it would have then.
- For 21 titles only a rewatch was recorded, so their first year isn't known. I know which period it was, from the rewatch date or from memory.
- Some groups are small: 8 anime, and 16 rewatches that aren't animated.
- Two things moving together doesn't show that one causes the other.

## The data
See [DATA_SOURCES.md](DATA_SOURCES.md) and [LICENSES.md](LICENSES.md). Information courtesy of IMDb (https://www.imdb.com). Used with permission. This product uses the TMDB API but is not endorsed or certified by TMDB.
