# santacon: script notes (written 2026-12-13, the day after posting, from the session log)

audience: general
format: 2nd-person escalation chain (FORMATS #3), current-event hook, posted on the day of the event (Sat 2026-12-12)

## How this reel was made, in order

1. **Trend-search draft (`reels/rsvp`), rejected.** A subagent wrote it from 12 news-style web searches and two
   article reads, without watching any reels. Owner: "too vague and general, not funny enough".
2. **Studied real reels.** `ig_stats.py discover --users semigenius --limit 50`, then the eight most-viewed reels of
   the last month and two weak ones were downloaded and transcribed into the private `library/refs/semi/`. The pattern
   is the "absurd escalation chain" style note in `docs/AUDIENCES.md`.
3. **`reels/dunesday` draft, rejected.** Right structure, but clean and not specific. Owner: "why do you expect things
   to be clean?" and "i don't like this dunesday concept can you make a santacon one".
4. **First SantaCon draft, rejected** as "not specific enough". The owner pasted a post by a Murray Hill resident and
   added "zara pleather".
5. **Second SantaCon draft (`lines.txt`), approved on the first read.** Written from the resident's point of view.
6. **Set.** The owner rejected a hand-built avenue and pointed to `github.com/mrdoob/slop-newyork`; backgrounds are
   stills from it (`plates/`, `plates.json`) with our cast in front (`reelkit/sets/plate.js`).
7. **Build.** Voice and word timings, `reelkit/chars/santa.js` (Santa, Mrs. Claus, instanced crowd),
   `reelkit/sets/station.js`, review sheet, subject check, 1080p render.
8. **Sound.** The owner asked for the real song; "Mr. Brightside" was fetched with yt-dlp into gitignored
   `music/santacon/` and mixed in by `sounds.py`.

## Specifics: SantaCon NYC, from a Murray Hill resident's point of view

### From the owner (pasted post + message, 2026-12-12)

- Murray Hill — the neighbourhood that gets overrun
- 22-year-olds from Long Island — who the Santas are
- High Noons ("seventh High Noon before noon") — the drink
- Zara pleather — the Mrs. Claus going-out outfit
- "Tomorrow is their Super Bowl" — not used

### From the model's memory (marked unverified at the time; the owner approved the script with them in)

- Mr. Brightside as the song nobody from Long Island can resist — used as the fake-logic fix
- The name Kyle
- Ronkonkoma — the LIRR branch terminus
- Kyle's mom, the minivan, baked ziti
- The finished basement with a bar
- A flex-wall ("fake wall") room in Murray Hill at $4,300 a month
- No coats on the Mrs. Clauses
- The bagel as the resident's morning errand

### Made up

- Track 19, the 10:42 to Ronkonkoma, the 8:12 to Penn
- "Four thousand Santas" on the block

### Chains

- Kyle → Long Island → LIRR → Penn Station → Ronkonkoma → mom's minivan → finished basement → baked ziti
- Murray Hill rent ($4,300, fake wall) → Kyle's basement (rent zero) → you become a Kyle → back to Third Avenue

### Checkable facts (web searches, 2026-12-12)

- SantaCon NYC 2026 was Saturday Dec 12, 9 a.m. to 9 p.m., bars between Penn Station, Times Square and Murray Hill —
  https://secretnyc.co/santacon-nyc-2026/ ; https://pix11.com/news/local-news/santacon-nyc-returns-this-weekend-every-bar-you-can-avoid/
- About 25,000 expected —
  https://tldrdailynews.com/news/business/local-news/nyc-santacon-2026-to-draw-25000-amid-transit-alcohol-bans-and-fraud-scandal-h-ga5yo2nx
- The MTA banned alcohol on LIRR and Metro-North trains and platforms for the weekend —
  https://abc7ny.com/post/santacon-returns-new-york-city-saturday/20149881/ ; https://yonkerstimes.com/no-booze-on-mta-trains-for-santacon-2026/

### Searches run, and what they found

| query | found |
|---|---|
| SantaCon NYC 2026 date | the date |
| SantaCon NYC 2026 reddit Murray Hill "High Noon" Long Island bars avoid | schedule and bar area; no Reddit threads, no High Noon |
| SantaCon stereotypes jokes "Murray Hill" LIRR Penn Station Joshua Tree bar finance bros Santa suit memes | old general roundups; nothing on Murray Hill, LIRR or finance bros |
| SantaCon 2026 TikTok outfits Zara faux leather pants "Mrs. Claus" girls what everyone wore memes | TikTok discovery pages; nothing on Zara or pleather |
| SantaCon NYC December 12 2026 what happened today LIRR alcohol ban crowds bars lines | the alcohol ban and the 25,000 estimate |

Web search gave the checkable layer only. Every stereotype detail came from the owner or from the model's memory.
The meme-page route (`library/meme_pages.txt`, `caption_grep.py`) was built after this script and was not used for it.

## Result

Numbers and the reading are in `postmortem.md` next to this file (local only, gitignored), written by
`python3 reelkit/insights/ig_stats.py postmortem --reel santacon`. The belief it produced is in `library/LEARNINGS.md`.
