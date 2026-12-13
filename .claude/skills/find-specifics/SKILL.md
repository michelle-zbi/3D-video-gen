---
name: find-specifics
description: Find hyperspecific, stereotype-level details for a topic (the exact drink, outfit, shop, train line, name, price, complaint) before writing a general-audience reel script. Use when asked to "find specifics", "find the memes/stereotypes about X", "make it more specific", or at step 1b of script_lab.md.
---

# Find specifics

Goal: 20–30 details about the topic that only someone living it would name, each with a source, plus the chains that link
them (Kyle → Long Island → LIRR → Ronkonkoma → mom's finished basement → baked ziti). Nothing is kept in a shared library. Generate and search fresh for every reel, and write the result to
`reels/<name>/script_notes.md` under "Specifics". The model can list a group's stereotypes from memory each time, so a
saved sheet of them adds nothing and makes reels repeat each other.

Three things cannot be regenerated, and they live in earlier reels' notes. Read them first
(`grep -ril <group> reels/*/script_notes.md`):
- what the owner pasted or said about this group;
- which details the owner struck as untrue;
- which details and chains were already used, so this reel finds different ones.

Split the topic into its stereotypes first (SantaCon → the Long Island 22-year-old, the Mrs. Claus going-out outfit,
the Murray Hill resident). Search each one separately; a detail belongs to a stereotype, not to the event.

## Sources, best first. Stop a source when it stops giving new details.

1. **What the owner pasted.** Take every noun from it. Ask for one or two example posts if none were given.
2. **Meme pages on Instagram** (their job is exactly this):
   - `python3 reelkit/insights/ig_stats.py discover --users $(grep -v '^#' library/meme_pages.txt | awk '{print $1}') --limit 50`
     refreshes `library/discover.json` (captions, likes, comments, permalinks). Add `--users <handle>` for a page that
     fits the topic better; unknown handles are reported as "Invalid user id".
   - `python3 reelkit/insights/caption_grep.py murray hill "long island" santacon` prints matching captions, most
     commented first.
   - For the two or three best reels, get the words actually said: `reelkit/insights/add_ref.sh <permalink>` then read
     the transcript in `library/refs/`. Captions are thin; the joke is in the audio and on-screen text.
   - Hashtag search (`ig_stats.py hashtag --tags ...`) exists but Meta refuses it until the app passes review for
     "Instagram Public Content Access" (checked 2026-12-12). Skip it unless the owner says the review went through.
   - The API cannot read comments on other people's posts.
3. **People talking about it on the web** (WebSearch, mode "extended"; open the threads, summaries lose the details):
   - `site:reddit.com "<stereotype>" starter pack`, `"things only people from <place> understand"`,
     `"<place>" stereotypes reddit`, `"<event>" "every year" annoying`, `"<type of person>" uniform OR outfit`.
   - Subreddits for the place (r/nyc, r/longisland, r/AskNYC) and r/starterpacks.
4. **News** only for checkable facts: dates, routes, bans, crowd numbers, prices.
5. **Own memory**, marked "unverified". Do this for every topic, not only when the other sources run dry: write
   10–15 details and the chains between them from what you know of the group (names, towns, train lines, food, rent,
   songs, parents' houses). On `santacon` this supplied eight of the details in the approved script, and web search
   supplied none. The owner strikes the ones that are off before the script is written.

## Output (in `reels/<name>/script_notes.md`)

```
## Specifics: <topic>
### <stereotype>
- <detail> — what it signals — source (owner paste / @page permalink / reddit url / news url / unverified)
### Chains
- A → B → C (why each step follows)
### Checkable facts
- <fact> — url
```

Rules: take details, never wording. Prefer a detail that showed up in two unrelated sources. Drop anything that is only
an insult with no observable detail (a brand, place, object, habit) attached. Show the sheet to the owner before the
script; they will know which ones are true.
