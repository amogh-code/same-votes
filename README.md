# Election Engine

Same votes, different parliaments. Real results from seven countries, counted twelve ways, in your browser.

**Open it: https://amogh-code.github.io/same-votes/**

Built by Amogh Sai Krishnan. More at [All my cool projects](https://amogh-code.github.io/).

## What is inside

- **Parliament**: India 2024, UK 2024, Canada 2025, Australia 2025, France 2024, Germany 2025 and New Zealand 2026. Mark a rule on the ballot paper and every seat walks to its new bench or its place on the map.
- **Puzzles**: ten, from counting 55 ballots to Arrow's theorem.
- **Ballot boxes**: all 346 contested wards of Scotland's 2022 council elections, 1.85 million ranked ballots.
- **Proof**: each rule run live against a place that really uses it. 6,022 of 6,022 known outcomes match.

## Run it

```
python3 -m http.server      # any static server will do
npm test                    # recounts every election (Node 20 or newer)
```

## How it is laid out

| Folder | What it holds |
| --- | --- |
| `js/engine` | the counting rules, no dependencies. Start with `rules.js` |
| `js/ui` | the four rooms |
| `data` | the elections, built by `tools/build` |
| `tools/build` | turns the downloaded source files into `data` |
| `tests` | unit tests, brute-force checks and the country checks |

The source files are not copied here. `data/SOURCES.tsv` lists every one with its address, publisher and licence. To rebuild the data, download them into a folder with the same paths and run `RAW=that/folder node tools/build/index.mjs`. Reading the US sheet needs Python with `openpyxl`.

## Second choices

Instant runoff, two rounds, Condorcet and the single transferable vote need to know who people would pick next.

| Country | Where second choices come from | Tested on places it had not seen |
| --- | --- | --- |
| Australia | the official count | 145 of 150 winners |
| France | the real second round | 468 of 501 winners |
| Scotland | ranked council ballots, 2022 | 315 of 346 winners |
| England, Wales | YouGov ranking survey, July 2024 | not testable |
| Canada | Innovative Research survey, April 2025 | not testable |
| India, Germany, New Zealand, Northern Ireland | nobody asked, so spare votes follow first choices | not testable |

## What it cannot know

People and parties would behave differently under different rules. This page moves the counting, never the voters. India's file is an unofficial copy of the Election Commission's results (all 543 winners match, the vote total is 914 higher). New Zealand, Spain, Greece and the Scottish Parliament come from Wikipedia's tables of official figures. Pairs and groups of constituencies are drawn by this page.

## Licences

Code: MIT. Sources and their licences are listed in [`data/SOURCES.tsv`](data/SOURCES.tsv): UK Open Parliament Licence, AEC CC BY 4.0, Germany dl-de/by-2-0, France Licence Ouverte 2.0, Stats NZ CC BY 4.0, Wikipedia CC BY-SA 4.0. Typeface: Archivo, SIL Open Font License (`fonts/OFL.txt`).

## The start page

`index.html` is the start page: what this is, how to use it, then Start. The project itself is `play.html` beside it. The start page is written by [`start/make.mjs`](https://github.com/amogh-code/amogh-code.github.io/tree/main/start) in the home page repo, so change it there. Links with a `?` or `#` skip straight to `play.html`.
