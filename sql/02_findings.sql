-- name: overall
SELECT count(*) AS titles, round(avg(my_score), 4) AS my_average, median(my_score) AS my_median, round(stddev_samp(my_score), 4) AS my_spread,
       count(gap) AS compared, round(avg(my_score) FILTER (gap IS NOT NULL), 4) AS my_average_compared,
       round(avg(imdb_score), 4) AS imdb_average, round(stddev_samp(imdb_score), 4) AS imdb_spread,
       round(avg(gap), 4) AS average_gap, round(avg(abs(gap)), 4) AS average_miss,
       round(avg((gap > 0)::INT) FILTER (gap IS NOT NULL), 4) AS share_above, round(corr(my_score, imdb_score), 4) AS correlation,
       round(avg(enjoyment), 4) AS enjoyment, round(avg(craft), 4) AS craft,
       count(*) FILTER (enjoyment > craft) AS enjoyed_more, round(avg((enjoyment > craft)::INT), 4) AS share_enjoyed_more,
       count(*) FILTER (my_score >= 9) AS nines, count(*) FILTER (my_score < 5) AS under_five
FROM fact_score;

-- name: by_kind
SELECT kind, count(*) AS titles, round(avg(my_score), 4) AS my_average, round(avg(gap), 4) AS average_gap,
       round(stddev_samp(gap) / sqrt(count(gap)), 4) AS gap_error
FROM dim_title JOIN fact_score USING (title_id) GROUP BY kind ORDER BY titles DESC;

-- name: by_genre
SELECT genre, count(*) AS titles, round(avg(my_score), 4) AS my_average, round(avg(gap), 4) AS average_gap,
       round(1.96 * stddev_samp(gap) / sqrt(count(gap)), 4) AS gap_95
FROM bridge_title_genre JOIN dim_genre USING (genre_id) JOIN fact_score USING (title_id)
GROUP BY genre HAVING count(*) >= 15 ORDER BY average_gap DESC;

-- name: by_decade
SELECT decade_made, count(*) AS titles, round(avg(my_score), 4) AS my_average, round(avg(gap), 4) AS average_gap
FROM dim_title JOIN fact_score USING (title_id) GROUP BY decade_made ORDER BY decade_made;

-- name: by_length
SELECT length_band, count(*) AS titles, round(avg(my_score), 4) AS my_average, round(avg(gap), 4) AS average_gap
FROM dim_title JOIN fact_score USING (title_id) WHERE is_film GROUP BY length_band ORDER BY CASE length_band WHEN 'Up to 90 min' THEN 1 WHEN '91-120 min' THEN 2 WHEN '121-150 min' THEN 3 ELSE 4 END;

-- name: rewatch
-- Same question inside each group, because cartoons are both rewatched more and scored higher.
SELECT animated, rewatched, count(*) AS titles, round(avg(my_score), 4) AS my_average, round(avg(imdb_score), 4) AS imdb_average, round(avg(gap), 4) AS average_gap
FROM dim_title JOIN fact_score USING (title_id) GROUP BY GROUPING SETS ((animated, rewatched), (rewatched)) ORDER BY animated NULLS FIRST, rewatched;

-- name: nostalgia
-- Older memories score higher, until cartoons and everything else are looked at separately.
SELECT first_watched, animated, count(*) AS titles, round(avg(gap), 4) AS average_gap, round(1.96 * stddev_samp(gap) / sqrt(count(gap)), 4) AS gap_95
FROM dim_title JOIN fact_score USING (title_id) GROUP BY GROUPING SETS ((first_watched, animated), (first_watched)) ORDER BY first_watched, animated NULLS FIRST;

-- name: most_rewatched
SELECT title_id, title, times_watched, my_score, enjoyment FROM dim_title JOIN fact_score USING (title_id)
WHERE times_watched > 2 ORDER BY times_watched DESC, my_score DESC;

-- name: loved_more
SELECT title_id, title, year_made, my_score, round(gap * 2) / 2 AS about FROM dim_title JOIN fact_score USING (title_id) ORDER BY gap DESC NULLS LAST LIMIT 6;

-- name: loved_less
SELECT title_id, title, year_made, my_score, round(gap * 2) / 2 AS about FROM dim_title JOIN fact_score USING (title_id) ORDER BY gap NULLS LAST LIMIT 6;

-- name: guilty
SELECT title_id, title, enjoyment, craft, enjoyment_minus_craft FROM dim_title JOIN fact_score USING (title_id) ORDER BY enjoyment_minus_craft DESC, title LIMIT 6;

-- name: categories
SELECT category, count(*) AS titles, round(avg(score), 4) AS average, round(corr(score, enjoyment), 4) AS moves_with_enjoyment
FROM fact_category_score JOIN dim_category USING (category_id) JOIN fact_score USING (title_id)
WHERE category_key <> 'enjoyment' GROUP BY category HAVING count(*) >= 60 ORDER BY moves_with_enjoyment DESC;

-- name: by_year_watched
WITH y AS (SELECT year(date) AS year, count(*) AS titles FROM fact_first_watch WHERE date IS NOT NULL GROUP BY 1)
SELECT year, titles, sum(titles) OVER (ORDER BY year) AS so_far, titles - lag(titles) OVER (ORDER BY year) AS change FROM y ORDER BY year;

-- name: best_run
-- My longest run of titles scored 8 or more in 2026, in the order I first watched them (a gaps-and-islands query).
WITH ordered AS (
    SELECT title_id, title, my_score, date, row_number() OVER (ORDER BY date, title_id) AS place FROM dim_title JOIN fact_score USING (title_id) JOIN fact_first_watch USING (title_id)
    WHERE year(date) = 2026),
good AS (SELECT *, place - row_number() OVER (ORDER BY place) AS island FROM ordered WHERE my_score >= 8)
SELECT count(*) AS length, min(date)::VARCHAR AS starts, max(date)::VARCHAR AS ends, arg_min(title, place) AS first, arg_max(title, place) AS last FROM good GROUP BY island ORDER BY length DESC LIMIT 1;
