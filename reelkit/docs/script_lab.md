# Script lab: from "make the next reel" to a finished lines.txt

Output: `reels/<name>/lines.txt` plus `reels/<name>/script_notes.md`. One draft worth reacting to beats three
scored ones. (Rewritten 2026-12-27. The old version picked by scores: 10 scored premises, 3 full drafts, a 100-point rubric. `santacon` and `figuring`, our two hits, came from a post the owner pasted plus their feedback, with no
premise or rubric scores in their notes, and `blessyou` scored itself 92/100 and got under 300 views.)

## 0. Load context
- `docs/AUDIENCES.md`: fix the audience profile first, and for `general` name the group the reel is for.
- `library/LEARNINGS.md`: our own results and the open experiments. They outrank `library/PLAYBOOK.md`, which is built
  from other creators' reels. Pick one or two things to change from the best reel so far; the rest stays.
- `lines.txt` of our two best reels for that audience, for the voice.
- The chosen format's section in `library/FORMATS.md`.

## 1. Find the idea
1. **What the owner pasted or said.** A post, a joke, a complaint, a one-line idea. This is where both hits came from,
   so if there is one, use it and go to 1b. In a chat session with nothing to go on, ask for one or two posts they
   laughed at this week, and carry on with 2 and 3 meanwhile.
2. **Fresh outliers among the creators we track.** `library/discover.csv`, outlier ≥ 3 and age ≤ 7 days (run
   `ig_stats.py discover` first if the API allows it). Write down the *everyday act* under each one (wink, bath plug,
   birthday wish) and borrow only that. Never borrow their rule, story or characters.
3. **This week's events and memes**, by web search: things a broad audience is *living* (a holiday, a big release, the
   weather, the school calendar) and the everyday act each creates. Verify every fact you will say out loud (names,
   dates, counts). Unverified numbers become vague ("millions"), or get cut.

## 1b. Specifics sheet (`general` audience; before the script)
How to search is in the `find-specifics` skill (`.claude/skills/find-specifics/SKILL.md`).
- Collect 20–30 concrete details for the topic into `script_notes.md`, each tagged with where it came from: streets, the
  exact drink, the outfit and shop, the train line, the name everyone there has, prices, times of day, the song, the
  food, what residents complain about.
- Best sources first: the owner's paste (take the details, never the wording); people posting about it; the model's own
  memory, marked "unverified" until the owner approves; local news for checkable facts only.
- **Use at least 8 named specifics in a 40 s script, at least one in the first sentence.** This is for place/event
  premises. A micro-annoyance premise (F3b) needs physical specifics instead (the exact object, sound, number, the dumb
  tool you use) and must not need any place knowledge.

## 2. Pitch 3–5 one-line ideas
Skip this step when the owner supplied the premise.
- Each pitch is the hook sentence (≤ 13 words), the format, and where it ends up. No scores.
- They must be different *kinds* of idea (a place/event with its specifics, a universal micro-annoyance that ends at
  absurd scale, an emotional or horror rule story, a what-if). On 2026-12-19 five scripts in a row came out as the same
  kind because nobody listed alternatives.
- Drop a pitch if a viewer with no background can't read the situation from the first frame (`dunesday`), or if nobody
  can be named who would send it to a friend.
- In a chat session the owner picks. In an unattended run pick one yourself, say why in one sentence, and keep the
  others under `## Premises` in `script_notes.md` so the owner can swap.

## 3. Write one draft
- `lines.txt` format: `shot_id|spoken line`, one shot per line. Rule stories 2–3 s per shot, escalation ~1–1.6 s.
- Use the format's beat template and length band (FORMATS). Know the runner object, the twist, the cost, and which line
  the ending echoes before you start.

## 4. Read it back once and fix it
Read it as the person it is written for, then rewrite what fails:
- Is the whole situation clear from sentence one and frame 1?
- Does each beat *cause* the next, and does the scale keep growing? A list of unrelated gags is the most common fault.
- Does every line have something to draw? Could any line be in somebody else's video? Make it specific or cut it.
- Does the last line pay off the first, in ten words or so, as a picture?
- Would someone send this to one particular friend?

`python3 reelkit/insights/grade_script.py reels/<name>/lines.txt` prints length, words per shot and hook length. Use it for
timing only; it cannot tell a good script from a bad one.

**Cold read.** Give `lines.txt` (nothing else: no notes, no rules files) to a fresh agent and ask: where would you swipe away,
which line confuses you on first hearing, which beat isn't caused by the one before it, which lines could be in anyone's video,
who would you send it to, and what exact wording would you change. No scores. Take the fixes you agree with. (On
`deadbulb` such a read found the missing step between the street and the moon.) The owner is still the judge.

## 5. Show the owner
Show the full script and planned length, and wait for the OK. When they push back, change what they named and show it
again; `santacon` took two rejected drafts to get right. Their words go into `script_notes.md` unchanged.

## 6. Notes
`reels/<name>/script_notes.md` holds:
- `audience: kids|general` on its own line, and the named group
- `style: roblox|clay|lowpoly|realistic|…` on its own line (decides the prop source: only `realistic` reels may use
  `reelkit/tools/fetch_real.py` scanned/PBR props; everything else keeps the low-poly packs)
- where the idea came from, and the one or two things this reel tests
- for each detail, where it came from (owner / a source URL / model memory, unverified / made up), and the searches run

Then continue with the make-reel skill (`.claude/skills/make-reel/SKILL.md`: voice → scene → render → review).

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
