"""Match my titles to IMDb by title and year, then check every match against the running time.

Reads data/raw/my-library.json and the IMDb files in data/raw/imdb/.
Writes data/private/matches.csv (never published: IMDb's terms don't allow republishing its data).
Fixes made by hand go in data/manual_matches.csv: n of my title, IMDb id, why.
"""
import json
import re
import unicodedata
from pathlib import Path

import duckdb
import pandas as pd

ROOT = Path(__file__).parent.parent
RAW = ROOT / "data/raw"
FILMS = ("movie", "tvMovie", "short", "video", "tvSpecial", "tvShort")
SHOWS = ("tvSeries", "tvMiniSeries", "tvShort", "tvSpecial")


def norm(s):
    """Letters and digits only: 'WALL·E' and 'WALL-E' become the same."""
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    s = s.replace("&", " and ")
    return re.sub(r"[^a-z0-9]+", "", re.sub(r"^the ", "", s))


def mine():
    lib = json.loads((RAW / "my-library.json").read_text())
    e = pd.DataFrame(lib["entries"])
    e = e[e.status.isin(["completed", "ongoing"])].copy()
    e["key"] = e.title.map(norm)
    e["year"] = pd.to_numeric(e.year, errors="coerce")
    return e


def main():
    e = mine()
    db = duckdb.connect()
    db.create_function("norm", norm, ["VARCHAR"], "VARCHAR", null_handling="special")
    db.register("want", e[["n", "key", "title", "year", "film", "mins"]])
    tsv = "read_csv('{}', delim='\t', quote='', escape='', header=true, nullstr='\\N', all_varchar=true)"
    lo, hi = int(e.year.min()) - 1, int(e.year.max()) + 1
    kinds = ",".join(f"'{k}'" for k in set(FILMS + SHOWS))
    fixes = ROOT / "data/manual_matches.csv"
    f = pd.read_csv(fixes) if fixes.exists() else pd.DataFrame({"n": [], "imdb": []})
    hand = ",".join(f"'{x}'" for x in f.imdb) or "''"
    # only titles of the right kind and years, with votes, are worth comparing
    db.execute(f"""
        CREATE TABLE t AS
        SELECT b.tconst, b.titleType AS kind, b.primaryTitle AS name, b.originalTitle AS original,
               b.startYear::INT AS year, b.runtimeMinutes::INT AS mins, b.genres,
               r.averageRating::DOUBLE AS crowd, r.numVotes::INT AS votes
        FROM {tsv.format(RAW / 'imdb/title.basics.tsv.gz')} b
        JOIN {tsv.format(RAW / 'imdb/title.ratings.tsv.gz')} r USING (tconst)
        WHERE b.tconst IN ({hand}) OR b.titleType IN ({kinds}) AND b.startYear::INT BETWEEN {lo} AND {hi} AND r.numVotes::INT >= 50""")
    db.execute("CREATE TABLE names AS SELECT tconst, norm(name) AS key, 0 AS how FROM t "
               "UNION SELECT tconst, norm(original), 1 FROM t")
    films, shows = str(FILMS), str(SHOWS)
    cand = db.execute(f"""
        WITH pairs AS (
            SELECT w.n, w.title, w.year AS my_year, w.mins AS my_mins, w.film, t.*, names.how,
                   abs(t.year - w.year) AS year_gap,
                   row_number() OVER (PARTITION BY w.n
                       ORDER BY (t.year = w.year AND names.how = 0) DESC, t.votes DESC, names.how) AS place
            FROM want w JOIN names ON names.key = w.key JOIN t USING (tconst)
            WHERE abs(t.year - w.year) <= 1
              AND ((w.film AND t.kind IN {films}) OR (NOT w.film AND t.kind IN {shows})))
        SELECT * EXCLUDE (place) FROM pairs WHERE place = 1""").df()

    if len(f):
        db.register("fix", f)
        by_hand = db.execute("""SELECT w.n, w.title, w.year AS my_year, w.mins AS my_mins, w.film, t.*, 9 AS how,
                                abs(t.year - w.year) AS year_gap
                                FROM fix JOIN want w USING (n) JOIN t ON t.tconst = fix.imdb""").df()
        assert len(by_hand) == len(f), "a fix points at nothing"
        cand = pd.concat([cand[~cand.n.isin(f.n)], by_hand])
    cand = cand.sort_values("n")
    assert cand.n.is_unique
    same = cand[cand.tconst.duplicated(keep=False)]
    (ROOT / "data/private").mkdir(exist_ok=True)
    cand.to_csv(ROOT / "data/private/matches.csv", index=False)

    lost = e[~e.n.isin(cand.n)]
    print(f"{len(cand)} of {len(e)} matched. By hand: {(cand.how == 9).sum()}")
    print("\nNOT MATCHED\n", lost[["n", "title", "year", "cat", "film", "mins"]].to_string(index=False))
    odd = cand[cand.film & (cand.my_mins > 0) & ((cand.my_mins - cand.mins).abs() > 6) | (cand.votes < 2000)]
    print("\nCHECK BY EYE (running time differs, or few votes)\n",
          odd[["n", "title", "my_year", "my_mins", "tconst", "kind", "name", "year", "mins", "votes", "crowd"]].to_string(index=False))
    if len(same):
        print("\nTWO OF MINE ON ONE IMDb TITLE\n", same[["n", "title", "tconst", "name"]].to_string(index=False))


if __name__ == "__main__":
    main()
