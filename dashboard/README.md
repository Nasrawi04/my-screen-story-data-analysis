# Power BI dashboard

Built in Power BI Desktop on a star schema: scores, category scores and first watches linked to titles, genres, categories and dates.

| My taste | Me and the crowd |
|---|---|
| ![My taste](../docs/dashboard-taste.jpg) | ![Me and the crowd](../docs/dashboard-crowd.jpg) |
| **What makes me enjoy it** | **Nostalgia or cartoons** |
| ![What makes me enjoy it](../docs/dashboard-enjoyment.jpg) | ![Nostalgia or cartoons](../docs/dashboard-nostalgia.jpg) |
| **My 2026** | **One title** |
| ![My 2026](../docs/dashboard-2026.jpg) | ![One title](../docs/dashboard-title.jpg) |

- `measures.md`: all 50 DAX formulas, each with a line on what it does.
- `checks.csv`: 52 answers worked out with SQL and compared with Power BI. All match.
- The Power BI file isn't here because it holds IMDb's scores, which I can't share. The dashboard shows them only as averages of five or more titles, or as gaps rounded to the nearest half point.

Information courtesy of IMDb (https://www.imdb.com). Used with permission. This product uses the TMDB API but is not endorsed or certified by TMDB.
