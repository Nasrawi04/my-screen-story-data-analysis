-- Star schema: one row per title in the middle, with titles, genres, rating categories and dates around it.
-- lib_* and matches are loaded by src/analyse.py.

-- When I first watched each title. MyScreenFolio's own "done" date is the LATEST time I finished it, so films use the diary's earliest viewing.
-- Shows use the date I first finished them, because most of their episodes were entered later with that one date.
-- Where only a rewatch is recorded, the date stays empty. The period is known if the rewatch leaves one possibility, else it comes from data/first_viewings.csv.
CREATE MACRO period_of(y) AS CASE WHEN y <= 2014 THEN '2008-2014' WHEN y <= 2019 THEN '2015-2019' WHEN y <= 2025 THEN '2020-2025' ELSE '2026' END;
CREATE TABLE first_watch AS
WITH d AS (
    SELECT n, min(date::DATE) AS earliest, bool_or(no = 1 AND NOT re) AS has_first FROM lib_diary GROUP BY n),
w AS (
    SELECT e.n, e.year::INT AS made, coalesce(d.has_first, true) AS has_first,
           CASE WHEN e.film THEN least(d.earliest, e.done::DATE) ELSE e.done::DATE END AS known_by
    FROM lib_titles e LEFT JOIN d USING (n) WHERE e.status IN ('completed', 'ongoing'))
SELECT w.n, CASE WHEN has_first THEN known_by END AS date,
       CASE WHEN has_first OR period_of(made) = period_of(year(known_by)) OR year(known_by) <= 2014 THEN period_of(year(known_by)) ELSE a.period END AS period
FROM w LEFT JOIN lib_first_viewings a USING (n);

CREATE TABLE dim_title AS
SELECT e.n AS title_id, e.title,
       CASE e.cat WHEN 'movies' THEN 'Film' WHEN 'tv' THEN 'TV show' WHEN 'anime' THEN 'Anime' ELSE 'Cartoon' END AS kind,
       e.cat IN ('anime', 'cartoons') AS animated,
       e.film AS is_film,
       e.year::INT AS year_made,
       (e.year::INT // 10 * 10) || 's' AS decade_made,
       year(f.date) AS year_first_watched, f.period AS first_watched,
       e.times AS times_watched, e.times > 1 AS rewatched,
       CASE WHEN NOT e.film THEN 'Series' WHEN m.mins <= 90 THEN 'Up to 90 min' WHEN m.mins <= 120 THEN '91-120 min'
            WHEN m.mins <= 150 THEN '121-150 min' ELSE 'Over 150 min' END AS length_band
FROM lib_titles e JOIN matches m USING (n) JOIN first_watch f USING (n)
WHERE e.status IN ('completed', 'ongoing');

-- Scores. The crowd's score only counts with 1,000 votes or more.
CREATE TABLE fact_score AS
SELECT t.title_id, e.score AS my_score, e.enjoyment, round(e.core, 4) AS craft,
       round(e.enjoyment - e.core, 4) AS enjoyment_minus_craft,
       CASE WHEN m.votes >= 1000 THEN m.crowd END AS imdb_score,
       CASE WHEN m.votes >= 1000 THEN round(e.score - m.crowd, 2) END AS gap,
       floor(e.score * 2) / 2 AS my_score_band,
       CASE WHEN m.votes >= 1000 THEN round((e.score - m.crowd) * 2) / 2 END AS gap_band,
       rank() OVER (ORDER BY e.score DESC) AS my_rank,
       rank() OVER (PARTITION BY t.kind ORDER BY e.score DESC) AS my_rank_in_kind
FROM dim_title t JOIN lib_titles e ON e.n = t.title_id JOIN matches m ON m.n = t.title_id;

CREATE TABLE dim_genre AS
SELECT row_number() OVER (ORDER BY genre) AS genre_id, genre
FROM (SELECT DISTINCT unnest(string_split(genres, ',')) AS genre FROM matches);

CREATE TABLE bridge_title_genre AS
SELECT m.n AS title_id, g.genre_id
FROM (SELECT n, unnest(string_split(genres, ',')) AS genre FROM matches) m JOIN dim_genre g USING (genre)
WHERE m.n IN (SELECT title_id FROM dim_title);

CREATE TABLE dim_category AS
SELECT row_number() OVER (ORDER BY titles DESC, category) AS category_id, category_key, category FROM (
SELECT l.key AS category_key, l.label AS category, count(*) AS titles
FROM lib_ratings r JOIN lib_labels l ON l.key = CASE r.key WHEN 'voice_acting' THEN 'acting' WHEN 'action' THEN 'spectacle' ELSE r.key END
WHERE r.n IN (SELECT title_id FROM dim_title)
GROUP BY l.key, l.label);

CREATE TABLE fact_category_score AS
SELECT r.n AS title_id, c.category_id, r.score
FROM lib_ratings r
JOIN dim_category c ON c.category_key = CASE r.key WHEN 'voice_acting' THEN 'acting' WHEN 'action' THEN 'spectacle' ELSE r.key END
WHERE r.n IN (SELECT title_id FROM dim_title);

-- First watches by month, for the running total. Years before 2026 are remembered, so only the year is trusted there.
CREATE TABLE dim_date AS
SELECT d::DATE AS date, year(d) AS year, month(d) AS month_number, strftime(d, '%b') AS month, date_trunc('month', d)::DATE AS month_start
FROM range(DATE '2008-01-01', DATE '2027-01-01', INTERVAL 1 DAY) t(d);

CREATE TABLE fact_first_watch AS
SELECT n AS title_id, date FROM first_watch ORDER BY n;
