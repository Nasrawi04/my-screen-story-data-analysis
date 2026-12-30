# My Taste: the 50 measures

## My scores

### Titles

Films and shows scored.

```dax
Titles =
COUNTROWS ( fact_score )
```

### My average

Average of my scores. For one title, its score.

```dax
My average =
AVERAGE ( fact_score[my_score] )
```

### My average shown

My average, left blank for groups under 5 titles.

```dax
My average shown =
IF ( [Titles] >= 5, [My average] )
```

### Nines

Titles I scored 9 or more.

```dax
Nines =
CALCULATE ( [Titles], KEEPFILTERS ( fact_score[my_score] >= 9 ) )
```

### My rank

Place of one title among all 409, by my score. Ties share a place.

```dax
My rank =
IF ( HASONEVALUE ( dim_title[title_id] ), SELECTEDVALUE ( fact_score[my_rank] ) )
```

### Top place

Place among the titles shown. Equal scores go by enjoyment, then by name.

```dax
Top place =
IF ( HASONEVALUE ( dim_title[title_id] ) && [Titles] > 0, RANKX ( ALLSELECTED ( dim_title ), CALCULATE ( MAX ( fact_score[sort_key] ) ), , DESC ) )
```

## The crowd

### Titles compared

Titles with an IMDb score to compare with. One has too few votes.

```dax
Titles compared =
COUNT ( fact_score[gap] )
```

### Crowd average

Average IMDb score, only for 5 titles or more.

```dax
Crowd average =
IF ( [Titles compared] >= 5, AVERAGE ( fact_score[imdb_score] ) )
```

### Average gap

My score minus IMDb's, on average, only for 5 titles or more.

```dax
Average gap =
IF ( [Titles compared] >= 5, AVERAGE ( fact_score[gap] ) )
```

### Scored above the crowd

Share of titles I scored above IMDb.

```dax
Scored above the crowd =
DIVIDE ( CALCULATE ( [Titles compared], KEEPFILTERS ( fact_score[gap] > 0 ) ), [Titles compared] )
```

### Scored above the crowd shown

The same share, left blank for groups under 5 titles.

```dax
Scored above the crowd shown =
IF ( [Titles compared] >= 5, [Scored above the crowd] + 0 )
```

### Gap, nearest half

One title's gap, rounded to the nearest half point so IMDb's exact score is never shown.

```dax
Gap, nearest half =
IF ( HASONEVALUE ( dim_title[title_id] ), SELECTEDVALUE ( fact_score[gap_band] ) )
```

### Loved more place

Order by how far I scored above the crowd. Used only to rank.

```dax
Loved more place =
IF ( HASONEVALUE ( dim_title[title_id] ) && [Titles compared] = 1, RANKX ( ALLSELECTED ( dim_title ), CALCULATE ( MAX ( fact_score[gap] ) ), , DESC ) )
```

### Loved less place

Order by how far I scored below the crowd. Used only to rank.

```dax
Loved less place =
IF ( HASONEVALUE ( dim_title[title_id] ) && [Titles compared] = 1, RANKX ( ALLSELECTED ( dim_title ), CALCULATE ( MAX ( fact_score[gap] ) ), , ASC ) )
```

### Average gap, animated

Average gap for cartoons and anime.

```dax
Average gap, animated =
CALCULATE ( [Average gap], KEEPFILTERS ( dim_title[animated] = TRUE () ) )
```

### Average gap, not animated

Average gap for everything that isn't animated.

```dax
Average gap, not animated =
CALCULATE ( [Average gap], KEEPFILTERS ( dim_title[animated] = FALSE () ) )
```

### Titles, animated

Animated titles with an IMDb score to compare.

```dax
Titles, animated =
CALCULATE ( [Titles compared], KEEPFILTERS ( dim_title[animated] = TRUE () ) )
```

### Titles, not animated

Other titles with an IMDb score to compare.

```dax
Titles, not animated =
CALCULATE ( [Titles compared], KEEPFILTERS ( dim_title[animated] = FALSE () ) )
```

## Enjoyment

### Enjoyment

Average enjoyment score.

```dax
Enjoyment =
AVERAGE ( fact_score[enjoyment] )
```

### Craft

Average craft score: the mean of the category scores.

```dax
Craft =
AVERAGE ( fact_score[craft] )
```

### Enjoyed more than craft

Share of titles whose enjoyment is above their craft score.

```dax
Enjoyed more than craft =
DIVIDE ( CALCULATE ( [Titles], KEEPFILTERS ( fact_score[enjoyment_minus_craft] > 0 ) ), [Titles] )
```

## Categories

### Category average

Average score in a category.

```dax
Category average =
AVERAGE ( fact_category_score[score] )
```

### Category titles

Titles scored in a category.

```dax
Category titles =
COUNTROWS ( fact_category_score )
```

### Category average, everything

My average in a category across all titles.

```dax
Category average, everything =
CALCULATE ( [Category average], REMOVEFILTERS ( dim_title ) )
```

### Category average, everything shown

The same average, left blank for categories scored on fewer than 5 titles.

```dax
Category average, everything shown =
IF ( CALCULATE ( [Category titles], REMOVEFILTERS ( dim_title ) ) >= 5, [Category average, everything] )
```

### Moves with enjoyment

Correlation between a category's score and enjoyment. 1 means they always move together.

```dax
Moves with enjoyment =
VAR rows_ = ADDCOLUMNS ( fact_category_score, "@e", LOOKUPVALUE ( fact_score[enjoyment], fact_score[title_id], fact_category_score[title_id] ) )
VAR mx = AVERAGEX ( rows_, fact_category_score[score] )
VAR my = AVERAGEX ( rows_, [@e] )
VAR top_ = SUMX ( rows_, ( fact_category_score[score] - mx ) * ( [@e] - my ) )
VAR sx = SUMX ( rows_, ( fact_category_score[score] - mx ) ^ 2 )
VAR sy = SUMX ( rows_, ( [@e] - my ) ^ 2 )
RETURN DIVIDE ( top_, SQRT ( sx * sy ) )
```

## First watches

### First watches

Titles by the date I first finished them.

```dax
First watches =
COUNTROWS ( fact_first_watch )
```

### First watches, running total

First watches so far in the year.

```dax
First watches, running total =
CALCULATE ( [First watches], DATESYTD ( dim_date[date] ) )
```

### First watches shown

First watches, showing 0 for a month with none.

```dax
First watches shown =
[First watches] + 0
```

### My average, first watches

My average for the titles first watched in the dates shown, from 5 titles up.

```dax
My average, first watches =
CALCULATE ( [My average shown], TREATAS ( VALUES ( fact_first_watch[title_id] ), dim_title[title_id] ) )
```

### Place in the year

Place by my score among titles first watched in the dates shown.

```dax
Place in the year =
VAR ids = CALCULATETABLE ( VALUES ( fact_first_watch[title_id] ), REMOVEFILTERS ( dim_title ) )
RETURN IF ( HASONEVALUE ( dim_title[title_id] ) && NOT ISEMPTY ( fact_first_watch ), RANKX ( FILTER ( ALL ( dim_title ), dim_title[title_id] IN ids ), CALCULATE ( MAX ( fact_score[sort_key] ) ), , DESC ) )
```

## Titles

### Taste title

Page 1 title that follows the slicers.

```dax
Taste title =
VAR n = [Titles]
RETURN IF ( n = 0, "Nothing matches that choice", IF ( n < 5, n & IF ( n = 1, " title", " titles" ) & ", too few for a fair average", n & " titles, and I give " & FORMAT ( [My average], "0.0" ) & " on average" ) )
```

### Taste story

How many titles scored 9 or more.

```dax
Taste story =
"I scored " & [Nines] + 0 & " of them 9 or higher"
```

### Detail title

Name of the chosen title.

```dax
Detail title =
SELECTEDVALUE ( dim_title[name], "Right-click a title and choose Drill through" )
```

### Detail story

Kind and year of the chosen title.

```dax
Detail story =
IF ( HASONEVALUE ( dim_title[title_id] ), SELECTEDVALUE ( dim_title[kind] ) & ", " & SELECTEDVALUE ( dim_title[year_made] ) )
```

### Detail score

Score of the chosen title.

```dax
Detail score =
IF ( HASONEVALUE ( dim_title[title_id] ), [My average] )
```

### Detail rank

Place of the chosen title.

```dax
Detail rank =
IF ( HASONEVALUE ( dim_title[title_id] ), "#" & [My rank] )
```

### Detail gap

Rounded gap, or a note when there is none.

```dax
Detail gap =
IF ( HASONEVALUE ( dim_title[title_id] ), IF ( ISBLANK ( [Gap, nearest half] ), "No gap", FORMAT ( [Gap, nearest half], "+0.0;-0.0;0.0" ) ) )
```

### Detail gap note

Says which way the gap goes.

```dax
Detail gap note =
VAR g = [Gap, nearest half]
RETURN IF ( ISBLANK ( g ), "No IMDb score", IF ( g > 0, "Above the crowd", IF ( g < 0, "Below the crowd", "About the same" ) ) )
```

### Poster

Poster address of the chosen title.

```dax
Poster =
IF ( HASONEVALUE ( dim_title[title_id] ), SELECTEDVALUE ( dim_title[poster_url] ) )
```

### Batman poster

Poster address of The Batman.

```dax
Batman poster =
CALCULATE ( SELECTEDVALUE ( dim_title[poster_url] ), REMOVEFILTERS (), dim_title[title] = "The Batman" )
```

### Batman text

How often I watched The Batman, and its score.

```dax
Batman text =
VAR n = CALCULATE ( SELECTEDVALUE ( dim_title[times_watched] ), REMOVEFILTERS (), dim_title[title] = "The Batman" )
VAR s = CALCULATE ( [My average], REMOVEFILTERS (), dim_title[title] = "The Batman" )
RETURN "Watched " & IF ( n = 2, "twice", n & " times" ) & ", " & FORMAT ( s, "0.00" )
```

### Tip score

My score for the hover card.

```dax
Tip score =
FORMAT ( [Detail score], "0.00" )
```

### Tip enjoyment

Enjoyment for the hover card.

```dax
Tip enjoyment =
IF ( HASONEVALUE ( dim_title[title_id] ), FORMAT ( [Enjoyment], "0.0" ) )
```

## Colours

### Band colour

Gold for scores of 9 and up.

```dax
Band colour =
IF ( MAX ( fact_score[my_score_band] ) >= 9, "#E2BE74", "#5D9971" )
```

### Genre gap colour

Gold for animation, red below the crowd, green for the rest.

```dax
Genre gap colour =
VAR g = [Average gap]
RETURN IF ( g < 0, "#E6857E", IF ( SELECTEDVALUE ( dim_genre[genre] ) = "Animation", "#E2BE74", "#5D9971" ) )
```

### Kind gap colour

Gold for cartoons, red below the crowd, green for the rest.

```dax
Kind gap colour =
VAR g = [Average gap]
RETURN IF ( g < 0, "#E6857E", IF ( SELECTEDVALUE ( dim_title[kind] ) = "Cartoon", "#E2BE74", "#5D9971" ) )
```

### Decade gap colour

Red below the crowd, green for the rest.

```dax
Decade gap colour =
VAR g = [Average gap]
RETURN IF ( g < 0, "#E6857E", IF ( FALSE (), "#E2BE74", "#5D9971" ) )
```

### Gap colour

Red for one title below the crowd, gold above.

```dax
Gap colour =
VAR g = [Gap, nearest half]
RETURN IF ( g < 0, "#E6857E", IF ( g > 0, "#E2BE74", "#F4EEDC" ) )
```

### Dot colour

Gold for Superhero Movie, green for the rest.

```dax
Dot colour =
IF ( SELECTEDVALUE ( dim_title[title] ) = "Superhero Movie", "#E2BE74", "#5D9971" )
```
