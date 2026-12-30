"""Build the tables and findings with SQL, check them, and write what the website and Power BI need.

Run after src/match.py. The Power BI tables hold IMDb scores, so they stay in data/private/ and are never published.
The website file has my own scores, plus IMDb only as averages and gaps rounded to the nearest half point.
"""
import json
import random
from pathlib import Path

import duckdb
import pandas as pd

ROOT = Path(__file__).parent.parent
lib = json.loads((ROOT / "data/raw/my-library.json").read_text())

db = duckdb.connect()
titles = pd.DataFrame([{k: v for k, v in e.items() if k not in ("ratings", "genres")} for e in lib["entries"]])
db.register("lib_titles", titles)
# Acting and voice acting are one category, and so are action and spectacle. Where a title has both, use the one MyScreenFolio shows.
OTHER = {"cartoons": {"acting", "spectacle"}, "anime": {"acting", "spectacle"}, "movies": {"voice_acting", "action"}, "tv": {"voice_acting", "action"}}
db.register("lib_ratings", pd.DataFrame([(e["n"], k, float(v)) for e in lib["entries"] for k, v in e["ratings"].items() if k not in OTHER[e["cat"]]], columns=["n", "key", "score"]))
db.register("lib_labels", pd.DataFrame(lib["labels"].items(), columns=["key", "label"]))
db.register("matches", pd.read_csv(ROOT / "data/private/matches.csv"))
db.register("lib_diary", pd.DataFrame(lib["diary"])[["n", "date", "re", "no"]])
db.register("lib_first_viewings", pd.read_csv(ROOT / "data/first_viewings.csv"))
db.execute((ROOT / "sql/01_tables.sql").read_text())


def table(name):
    return db.execute(f"SELECT * FROM {name}").df()


# ---- checks: stop if anything is off ----
t, s = table("dim_title"), table("fact_score")
assert len(t) == len(s) == t.title_id.nunique() == titles.status.isin(["completed", "ongoing"]).sum()
assert s.my_score.between(0, 10).all() and s.enjoyment.between(0, 10).all() and s.craft.between(0, 10).all()
assert t.drop(columns="year_first_watched").notna().all().all()
t.year_first_watched = t.year_first_watched.astype("Int64")
f = table("fact_first_watch").set_index("title_id").date
assert (t.year_first_watched.dropna() >= t.year_made[t.year_first_watched.notna()] - 1).all()
d = pd.DataFrame([x for x in lib["diary"] if x["date"]])
first = pd.to_datetime(d.groupby("n").date.min())
films = t.title_id[t.is_film]
assert (f[films].dropna() == first.reindex(films)[f[films].notna()]).all(), "a film's first watch isn't its earliest viewing"
assert (f.notna() == f.index.isin(d[(d.no == 1) & ~d.re].n) | ~f.index.isin(d.n)).all()
assert set(table("fact_category_score").title_id) == set(t.title_id)
assert not table("fact_category_score").duplicated(["title_id", "category_id"]).any()

# ---- findings, one per "-- name:" block ----
found = {}
for part in (ROOT / "sql/02_findings.sql").read_text().split("-- name: ")[1:]:
    name, query = part.split("\n", 1)
    found[name.strip()] = json.loads(db.execute(query).df().to_json(orient="records"))
o = found["overall"] = found["overall"][0]
random.seed(1)
gaps = sorted(s.gap.dropna())
means = sorted(sum(random.choices(gaps, k=len(gaps))) / len(gaps) for _ in range(4000))
o["average_gap_95"] = [round(means[100], 3), round(means[3899], 3)]
# titles I'd rather not show in the rewatch part. They still count in every average.
not_shown = {706}
found["most_rewatched"] = [x for x in found["most_rewatched"] if x["title_id"] not in not_shown]
# IMDb's scores can't be shared, and an average over one or two titles gives them away
for rows in found.values():
    for x in rows if isinstance(rows, list) else []:
        if x.get("titles", 5) < 5 and "average_gap" in x:
            x["average_gap"] = None
(ROOT / "data/processed").mkdir(exist_ok=True)
(ROOT / "data/processed/findings.json").write_text(json.dumps(found, indent=1, ensure_ascii=False))

# where I chose a poster of my own on MyScreenFolio, use TMDB's usual one
usual = pd.read_csv(ROOT / "data/standard_posters.csv").set_index("n").poster.to_dict()


def poster(n):
    return usual.get(n) or titles.set_index("n").poster[n].rsplit("/", 1)[-1]


def with_posters(x):
    return x.assign(year_first_watched=x.year_first_watched.astype("Int64"), poster_url=["https://image.tmdb.org/t/p/w342/" + poster(n) for n in x.title_id])


# ---- Power BI (private) ----
out = ROOT / "data/private/power_bi"
out.mkdir(parents=True, exist_ok=True)
for name in ("dim_title", "dim_genre", "bridge_title_genre", "dim_category", "dim_date", "fact_score", "fact_category_score", "fact_first_watch"):
    table(name).pipe(with_posters if name == "dim_title" else lambda x: x).to_csv(out / f"{name}.csv", index=False, encoding="utf-8-sig")

# ---- website ----
e = titles.set_index("n")
cats = table("dim_category")
by_title = table("fact_category_score").merge(cats[["category_id"]]).groupby("title_id")
# films enough people know to make a fair guessing game
votes = pd.read_csv(ROOT / "data/private/matches.csv").set_index("n").votes
rows = []
for r in t.merge(s, on="title_id").sort_values(["my_score", "title_id"], ascending=[False, True]).itertuples():
    known = {"q": 1} if r.kind == "Film" and votes[r.title_id] >= 150_000 and r.title_id not in not_shown else {}
    rows.append({
        "id": r.title_id, "t": r.title, "y": r.year_made, "k": r.kind, "s": r.my_score, "e": r.enjoyment, "c": round(r.craft, 1),
        "w": None if r.title_id in not_shown else r.times_watched, "p": poster(r.title_id),
        "g": None if pd.isna(r.gap) else round(r.gap * 2) / 2,
        "r": [[int(a), b] for a, b in by_title.get_group(r.title_id)[["category_id", "score"]].values.tolist()],
    } | known)
site = {"made": lib["made"][:10], "categories": dict(zip(cats.category_id.astype(int).tolist(), cats.category)), "titles": rows,
        "watchlist": int(titles.status.isin(["queue", "up_next"]).sum()), "found": found}
(ROOT / "site/data").mkdir(parents=True, exist_ok=True)
(ROOT / "site/data/site.json").write_text(json.dumps(site, ensure_ascii=False, separators=(",", ":")))

print(json.dumps(found, indent=1, ensure_ascii=False))
print("posters missing:", [r["t"] for r in rows if not r["p"]], (ROOT / "site/data/site.json").stat().st_size)
