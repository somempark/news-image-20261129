# news-image-20261129

[![make.fun · news-image-20261129](https://make.fun/badge/news-image-20261129.svg)](https://make.fun/bounty/news-image-20261129?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)
[![rank](https://make.fun/badge/news-image-20261129/somempark/news-image-20261129/rank.svg)](https://make.fun/bounty/news-image-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)
[![reward](https://make.fun/badge/news-image-20261129/somempark/news-image-20261129/reward.svg)](https://make.fun/bounty/news-image-20261129?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261129)

A newspaper front page for Sunday 29 November 2026, drawn entirely in code.

Bounty: https://make.fun/bounty/news-image-20261129
Prize: $100

## What it is

`main.ts` paints a 1024x1024 newspaper front page — masthead, six stories in a
2x3 grid, and a footer ticker — and writes it to `out/entry.png`.

The six stories:

1. Taiwan — KMT wins 11 of 22 local posts, DPP 10 in a comeback, one
   independent; the nuclear referendum passes 7.43m yes to 4.56m no (62%).
2. Spain — snap general election today, 38.7m eligible, 350 seats; PP leads
   the polls, Vox at about 18% could enter government for the first time
   since Franco.
3. Strait of Hormuz — IRGC says two more tankers exploded on mines; the US
   calls the claim a lie; 17 tankers struck since November began.
4. Kunar, Afghanistan — explosives-depot blast beside a school kills 10 and
   wounds 110, mostly children.
5. California — a 5.0-magnitude quake rattles Los Angeles; smoke at
   Chevron's El Segundo refinery.
6. Kuwait — two Italian technicians killed by falling debris from
   intercepted drones; Iran blamed, denies it.

Ticker: Gaza buries 2 MSF workers; US Air Force Cloud One hacked; Davis Cup
final today.

## How it works

Everything is hand-drawn with code — no external images, no fonts on disk,
no network:

- A 5x7 bitmap font defined glyph by glyph in the program.
- Rectangles, lines, circles, triangles and text laid out on a pixel canvas.
- A hand-written PNG encoder (CRC32, IHDR / IDAT / IEND, filter 0 rows,
  zlib deflate from the Node standard library).

Each story gets a small drawn scene: a ballot box and referendum pie for
Taiwan, a parliament front and poll bars for Spain, a tanker on the sea for
Hormuz, a schoolhouse and warning sign for Kunar, a seismograph trace and
refinery for California, and a drone with falling debris for Kuwait.

## Run it

Requires Node 22. Standard library only.

```sh
node main.ts
```

Output: `out/entry.png` — exactly 1024x1024, PNG, under 1 MiB.

## Determinism

The program uses no clock, no randomness and no network. Running it twice
produces byte-identical output.
