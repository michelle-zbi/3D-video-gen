# Script lab: from "make the next reel" to a finished lines.txt with no human direction

This is the procedure Claude follows. It turns [library/PLAYBOOK.md](../../library/PLAYBOOK.md) into a decision.
Output: `reels/<name>/lines.txt` plus `reels/<name>/script_notes.md`, which records why this script won.
Budget: ~30–45 min of thinking and writing, before any rendering.

## 0. Load context (5 min)
- Read `docs/AUDIENCES.md` and fix the audience profile first: it decides the premise world, the tone and the relatability test used in every step below.
- Read `library/PLAYBOOK.md` (rules, rubric), `library/LEARNINGS.md` (our own results, open experiments), and `library/FORMATS.md` (templates for the chosen format).
- Look at our latest numbers: `python3 reelkit/insights/ig_stats.py report`.
  - Run `ig_stats.py pull` first only if the API isn't rate-limited (HTTP 403 code 4 means skip it and use the existing results).
- Check the open-experiment table in LEARNINGS. If an experiment is queued, the new reel should test *that* knob and change nothing else.

## 1. Scan for premises (10 min)
1. **Fresh outliers among the creators we track.** From `library/discover.csv`, list the rows with outlier ≥ 3 and age ≤ 7 days (run `ig_stats.py discover` first if the API allows it).
   - For each one, write the *everyday act* under it (wink, bath plug, birthday wish).
   - That act is what to borrow. Never borrow their rule, story or characters.
2. **This week's events and memes.** Do 2–3 web searches:
   - "trending this week" plus the date
   - game, film or holiday releases this week
   - the TikTok or Instagram meme of the week
   - Keep only events a broad audience is *living* (a holiday, a big release, a weather event, a school-calendar moment), and say what everyday act it creates (calling in sick, family dinners, waiting in line).
   - Verify every fact you will say out loud (names, dates, counts). Unverified numbers become vague ("millions"), or get cut.
3. **The everyday-act bank:** sleep, alarm, shower and bath, sneeze, hiccups, lying, winking, blinking, birthdays, homework, a crush, siblings, grandparents, neighbours, a phone battery, group chats, being cold or hot, hunger, holidays.

## 1b. Specifics sheet (`general` audience; before any premise)
How to search is in the `find-specifics` skill (`.claude/skills/find-specifics/SKILL.md`): meme pages through the Meta
API, Reddit threads, then news for facts.
General premises read as vague unless the script is full of things only someone living it would name. Before writing,
collect 20–30 concrete details for the topic into `script_notes.md`, each tagged with where it came from:
- **Kinds:** neighbourhoods and streets, the exact drink, the exact outfit and shop, the train line and station, the
  name everyone there has, prices, times of day, the song, the food, what residents complain about.
- **Where they come from, best first:**
  1. Posts and jokes the owner pastes in (take the details, never the wording).
  2. People posting about it: Reddit threads, TikTok/Instagram comments, X. Open the posts; article summaries lose
     this layer.
  3. Local news for the checkable facts (dates, routes, bans, crowd numbers).
  4. Own memory, marked "unverified" until checked or approved by the owner.
- News-style web searches return only kind 3. If kinds 1–2 are empty, ask the owner for examples before writing.
- **Use at least 8 named specifics in a 40 s script, at least one in the first sentence.** This is for place/event
  premises. A micro-annoyance premise (F3b) needs physical specifics instead (the exact object, sound, number, the
  dumb tool you use) and must not need any place knowledge.

## 2. Generate 10 premises (5 min)
Write each as a single hook sentence (≤ 13 words), plus format, plus the loved one, plus the cost or twist. Spread them:
- 3 escalation chains on a place/event with its specifics (F3, the santacon/figuring kind)
- 3 escalation chains on a universal micro-annoyance that ends at absurd scale (F3b: tape with no end, one dead bulb
  killing the strand, a fitted sheet; no background knowledge needed, not even the city)
- 2 horror or emotional rule stories (PLAYBOOK F1, F2)
- 1 news hook framed as an everyday act (F4)
- 1 wild card (a what-if, or a format from a fresh outlier found in step 1)

Paste all 10 with their scores into `script_notes.md` under `## Premises` (grade_script.py warns if it is missing). A
script written without this step is a skip, not a shortcut: 2026-12-19, five scripts in a row came out as the same kind
of idea (place + event + stereotypes) because this step was skipped.

## 3. Score premises and keep 3 (5 min)
Score only the premise-level rubric criteria:
- universal (×2): a viewer with no context gets the hook in frame 1
- hook (×1.5)
- ingredient stack you *can* build (×1.5)
- emotional core (×1)
- scale (×1): by two thirds of the way through, has it gone absurdly beyond where it started (house → town → planet)?
  A chain that stops at "the local news" scores low here.

That's out of 70; drop anything under 47. Break ties toward:
- (a) the open experiment in LEARNINGS
- (b) the format our own data likes (long horror or emotional)
- (c) a premise we can render with existing kit pieces (`reelkit/docs/KIT.md`: sets, cast options, shot helpers)

## 4. Write 3 full scripts (15 min)
- Use the `lines.txt` format: `shot_id|spoken line`, one shot per line.
  - Rule stories: 2–3 s per shot.
  - Escalation: ~1.6 s per shot.
- Fill the beat template for the format (PLAYBOOK C). For every script, name in a comment at the top:
  - the runner object
  - the twist
  - the cost
  - which line the ending echoes
- Hit the length band for the format, estimated at 255 wpm (story 95–125 s ≈ 400–530 words; escalation 30–40 s ≈ 130–180 words).

## 5. Grade every line, then rewrite (10 min)
1. Run `python3 reelkit/insights/grade_script.py reels/<name>/lines.txt` on each script.
2. Read the `!` lines (no picture) and the `~` lines (mundane). Then check every line against detector items 3–5 (no consequence, a stock image, explains the picture).
3. Rewrite or cut each flagged line. Re-run until there are 0 `!` and every `~` is a setup that the next line breaks.
4. Score the full rubric (10 criteria, out of 100) for each script and write the scores into `script_notes.md`.
   - Rewrite the two weakest criteria once, then rescore.

## 6. Pick one and record why (5 min)
- Pick the highest score. On a tie within 5 points, pick the one that tests the open experiment.
- Write `reels/<name>/script_notes.md`:
  - the 10 premises with their premise scores
  - the 3 scripts' rubric tables
  - the winner and the one-sentence reason
  - which experiment knob it tests
  - the facts verified, with sources
  - `audience: kids|general` on its own line (the profile from `docs/AUDIENCES.md` the script was written and judged for)
  - `style: roblox|clay|lowpoly|realistic` on its own line (decides the prop source: only `realistic` reels may use
    `reelkit/tools/fetch_real.py` scanned/PBR props; everything else keeps the low-poly packs)
- Then continue with the normal pipeline (the make-reel skill, `.claude/skills/make-reel/SKILL.md`: voice → scene → render → review). Write the caption with step 6b.

## 6b. Caption (an experiment on every post)
The caption is a test variable, not boilerplate. Our creator data can't rank captions (discover.csv keeps only the first ~90 characters, and nothing there separates outliers), so we learn it from our own posts.
- Knobs (change **one** per post versus the last caption; keep the rest):
  - **line1:** `teaser` (first-person twist, e.g. "they pushed me out to sea at sunset. i wasn't dead") · `rule` (the hook rule) · `question` (asks the viewer) · `quote` (a line from the story)
  - **cta:** `vote` ("BOAT or SHORE 👇") · `share` ("send this to the friend who…": sends are the strongest reach signal on IG; ref23 used one) · `none`
  - **tags:** count (≥ 5 is the house minimum) and whether niche tags (#robloxhorror) or broad ones (#fyp) lead
  - **emoji:** yes / no; **case:** lowercase / sentence case
- Pick the knob with the fewest trials in `library/captions.csv`; write 2–3 variants that differ only on it; choose one.
- Log it in `library/captions.csv` (name, line1, cta, tags, emoji, case, knob_tested, text) before posting. Delivery to the user = the chosen caption + one line naming the knob it tests.

## 7. Close the loop (after posting)
- Add the reel to `library/reels.csv` (format, hook_type, tags) and fill its row in `library/captions.csv` if it isn't there.
- At 72 h, compare reach, shares and comments per caption knob in `library/captions.csv` (with this few posts it's a hint; only call a knob after ≥ 3 posts per arm).
- After 24 h and 72 h, the postmortem (no model tokens, about 1 min):
  `ig_stats.py pull && ig_stats.py comments && ig_stats.py postmortem --reel <name>`, and for a reel also on YouTube
  `yt_stats.py pull && yt_stats.py postmortem --reel <name>`. It compares the reel with the
  account's other reels and writes `reels/<name>/postmortem.md` (local only). The reel needs a row in
  `library/reels.csv` with `story_dir`, `length_s` and tags naming what was different about it.
  - Optional model step (a few thousand tokens): read `postmortem.md` next to `script_notes.md`, fill in its
    "Reading" section (which choices the outlier metrics point to, and what else changed at the same time), and update
    "Current beliefs" in `library/LEARNINGS.md`. A belief backed by one reel is marked as a hint.
- After 24 h and 72 h: `ig_stats.py report`. Then:
  - Add its hand labels (hook_type, premise, codes, beats, ending, cta) to `library/features_labels.csv`.
  - Run `python3 reelkit/insights/build_features.py`.
- If a result contradicts a PLAYBOOK rule, update the rule and its evidence line. Don't just append. Our own posts count as evidence only alongside the creator sample.
