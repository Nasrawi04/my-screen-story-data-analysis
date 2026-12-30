"""Correct answers and the zip for the Windows laptop. Run: .venv/bin/python dashboard/make_package.py"""
import zipfile
from pathlib import Path

import duckdb
import pandas as pd

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "data/private/power_bi"
con = duckdb.connect()
for f in DATA.glob("*.csv"):
    con.execute(f"CREATE TABLE {f.stem} AS SELECT * FROM read_csv('{f}')")
S = " FROM fact_score s JOIN dim_title t USING (title_id) "
G = S + "JOIN bridge_title_genre USING (title_id) JOIN dim_genre g USING (genre_id) "
C = " FROM fact_category_score f JOIN dim_category c USING (category_id) JOIN fact_score s USING (title_id) "
D = " FROM fact_first_watch w JOIN dim_date d USING (date) JOIN fact_score s USING (title_id) "
rows = []


def add(check, measure, filters, sql, digits=4):
    rows.append((check, measure, filters, round(float(con.execute(sql).fetchone()[0]), digits)))


add("Titles", "Titles", "none", "SELECT count(*)" + S)
add("My average", "My average", "none", "SELECT avg(my_score)" + S)
add("Titles compared", "Titles compared", "none", "SELECT count(gap)" + S)
add("Crowd average", "Crowd average", "none", "SELECT avg(imdb_score)" + S)
add("Average gap", "Average gap", "none", "SELECT avg(gap)" + S)
add("Scored above the crowd", "Scored above the crowd", "none", "SELECT count(*) FILTER (gap > 0) / count(gap)" + S)
add("Nines", "Nines", "none", "SELECT count(*)" + S + "WHERE my_score >= 9")
for band in (7, 7.5, 9):
    add(f"Titles in the {band} band", "Titles", f"my_score_band {band}", "SELECT count(*)" + S + f"WHERE my_score_band = {band}")
for kind in ("Film", "TV show", "Cartoon", "Anime"):
    add(f"{kind}: titles", "Titles", f"kind {kind}", "SELECT count(*)" + S + f"WHERE kind = '{kind}'")
    add(f"{kind}: average gap", "Average gap", f"kind {kind}", "SELECT avg(gap)" + S + f"WHERE kind = '{kind}'")
for genre in ("Animation", "Horror", "Sci-Fi", "Comedy"):
    add(f"{genre}: average gap", "Average gap", f"genre {genre}", "SELECT avg(gap)" + G + f"WHERE genre = '{genre}'")
add("Enjoyment", "Enjoyment", "none", "SELECT avg(enjoyment)" + S)
add("Craft", "Craft", "none", "SELECT avg(craft)" + S)
add("Enjoyed more than craft", "Enjoyed more than craft", "none", "SELECT avg((enjoyment_minus_craft > 0)::int)" + S)
for key in ("pacing", "writing", "story"):
    name = con.execute(f"SELECT category FROM dim_category WHERE category_key = '{key}'").fetchone()[0]
    add(f"{name}: average", "Category average", f"category {name}", "SELECT avg(score)" + C + f"WHERE category_key = '{key}'")
    add(f"{name}: moves with enjoyment", "Moves with enjoyment", f"category {name}", "SELECT corr(score, enjoyment)" + C + f"WHERE category_key = '{key}'")
for when in ("2008-2014", "2015-2019", "2020-2025", "2026"):
    add(f"First watched {when}: titles", "Titles", f"first_watched {when}", "SELECT count(*)" + S + f"WHERE first_watched = '{when}'")
    for a in (True, False):
        add(f"First watched {when}, animated {a}: gap", "Average gap", f"first_watched {when}, animated {a}", "SELECT avg(gap)" + S + f"WHERE first_watched = '{when}' AND animated = {a}")
for a in (True, False):
    add(f"Rewatched {a}: my average", "My average", f"rewatched {a}", "SELECT avg(my_score)" + S + f"WHERE rewatched = {a}")
    add(f"Rewatched {a}: crowd average", "Crowd average", f"rewatched {a}", "SELECT avg(imdb_score)" + S + f"WHERE rewatched = {a}")
add("First watches in 2026", "First watches", "year 2026", "SELECT count(*)" + D + "WHERE year = 2026")
add("Running total, September 2026", "First watches, running total", "year 2026, month Sep", "SELECT count(*)" + D + "WHERE year = 2026 AND month_number <= 9")
add("Titles with a first date", "First watches", "date not blank", "SELECT count(*)" + D)
add("The Batman: my score", "My average", "title The Batman", "SELECT my_score" + S + "WHERE title = 'The Batman'")
add("The Batman: gap, nearest half", "Gap, nearest half", "title The Batman", "SELECT gap_band" + S + "WHERE title = 'The Batman'")

e = pd.DataFrame(rows, columns=["check", "measure", "filters", "expected"])
e.to_csv(HERE / "expected.csv", index=False, encoding="utf-8-sig")
print(e.to_string())
target = HERE / "my-screen-story-power-bi.zip"
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(DATA.glob("*.csv")):
        z.write(f, f"screen/data/{f.name}")
    for n in ["START-HERE.md", "theme.json", "expected.csv", "website-look.jpg"]:
        z.write(HERE / n, f"screen/{n}")
print(zipfile.ZipFile(target).testzip() or "zip ok", len(z.namelist()), "files")
