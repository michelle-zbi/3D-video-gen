# Playbook: what separates our kind of reel's outliers from its average reels

Built 2026-11-23 from `library/features.csv` (90 reels). Rebuild with `python3 reelkit/insights/build_features.py`;
compare groups with `.venv/bin/python reelkit/insights/feature_stats.py [--with-refs]`.
Grade a script mechanically with `python3 reelkit/insights/grade_script.py reels/<name>/lines.txt`, then score it with the rubric in section E.
The procedure from "make the next reel" to a finished `lines.txt` is in [reelkit/script_lab.md](../reelkit/docs/script_lab.md).

> **Public copy:** the source data behind these numbers (the reference reels `ref1`…`ref23`, `library/refs/`, `library/features.csv`, `discover.csv`, our posting stats) stays in the author's private library; creators are anonymised. The rules stand on their own; the rebuild commands only work with your own data.

## How this was measured (read before trusting any rule)
- **Sample:** 33 outliers (≥ 3× the creator's median views) and 23 controls (0.7–1.3×), all ≥ 3 days old, 8 creators
  (max 5 outliers and 3 controls each). One more outlier was picked but is age-restricted and wouldn't download.
  Media is in `library/refs/discover/<shortcode>/` (the mp4 files are gitignored); `sample.csv` lists the picks. Plus the 23 refs and 11 of our posts.
- Because the ratio is views ÷ *that creator's* median, format, voice, art and audience are held constant.
  What's left is mostly **the idea and the writing**.
- **Mechanical features** (duration, wpm, cut rate, time to first word, hook length, you/I rate, profanity, "wait" count,
  repeats, no-image lines) come from whisper + ffmpeg. **Writing codes** (section A) were hand-coded by me from the transcripts.
  I knew each reel's group while coding, so treat a code-based result as a strong hint, not proof.
- **n is small.** With 33 vs 23, only big effects show up. Cliff's delta (d) runs from −1 to 1; |d| ≥ 0.33 is medium and ≥ 0.47 is large.
  The p values are Mann-Whitney for numbers and Fisher for yes/no features.
- **Our own reels** are a different test: 11 posts, 9 of them over 1 day old, all with views in the hundreds to low thousands. They are hints only.

## A. Ranked rules (strongest evidence first)

1. **Build the premise on an everyday act everyone has done.** This is the only single feature that clearly separates the groups.
   - 22/33 outliers (67%) vs 6/23 controls (26%), p = 0.006. With the refs added: 58% vs 24%, p = 0.011.
   - Outliers: winking, a birthday wish, pulling the bath plug, walking with your eyes closed, being drunk with the room spinning,
     being too hot under the blanket and too cold without it, an upstairs neighbour, lying, the steps you take.
   - Controls: a loop-stealing game, an ID card that says what kind of girlfriend you'd be, AI taking over, a jump-rope world, four alien planets.
   - It holds even inside one creator. creator A's 4 outliers are drunk spins, cold, an upstairs neighbour and the blanket.
     Their controls include a smart fridge snitching on an affair.
   - It also fits our own posts. The bottom three are insider tech (IPO lockup 201 views, h-index/total comp 152) and a car-theft chain (151).
     The top two are a door you must not open (2,934) and lying to grandma (1,912).
2. **Stack the ingredients.** Outliers carry a median of 5 of the 8 writing codes and controls carry 4 (d = +0.46, p = 0.003).
   The codes:
   - a loved one at stake (76% vs 61%)
   - a death or permanent cost (42% vs 22%)
   - a reframing twist (45% vs 35%)
   - the line-1 rule pays off at the climax (76% vs 65%)
   - three or more quick gags early (79% vs 65%)
   - the narrator is mocked, or mocks someone who turns out good (24% vs 13%)
   - the last line echoes a planted line (73% vs 65%)

   No one code is significant on its own; together they are. In our own posts, the code count tracks views at Spearman ρ = 0.65 (n = 9, p = 0.06).
3. **Pacing is table stakes, not a lever.** Within each creator, outliers and controls pace the same:
   - wpm 251 vs 253 (d = +0.03)
   - average shot 2.0 vs 2.1 s (d = −0.03)
   - duration 113 vs 116 s (d = −0.09)
   - first word at 0.0 s in all 56
   - hook sentence over at 2.7 s in both groups

   Re-tested 2026-12-30 for *where* things fall (`pacing.py evidence`, 33 vs 23): first turn, pauses, sentence lengths, cuts on a
   new sentence and the ending show no clear difference. Closest: outliers go a shorter time without a turn (median 32 vs 38 s,
   d = −0.30, p = 0.06, one of 21 numbers tested, so it may be chance).

   So hit the format's numbers (table below) and spend the effort on the idea. Don't expect to get an outlier by cutting faster.
4. **Pay off with a twist or a callback, never a moral or an ad.**
   - Outliers end on a twist or callback 58% of the time (19/33) vs 35% for controls (p = 0.11, a hint).
   - The only spoken moral ("we all need each other") and the only game ad are both controls.
5. **Use more turns.** Turn words (wait, but, until, then, instead, except, now) per 100 words: outliers 1.4, controls 1.0 (d = +0.35, p = 0.03).
   Each turn is a place where the story changes direction.
6. **Comments don't follow reach.** Outliers get fewer comments per 1k likes (4.2 vs 7.2, p = 0.04): big reach brings passive likers.
   - "Comment A or B" endings appear in both groups (3 outliers, 1 control).
   - On other creators' reels they boost comments, not views. On ours they have not: six `vote-cta` reels
     (funeralboat, blessyou, thankful, foodcoma, lastslice, elf) drew 1 comment in total, while two reels without one
     (door, santacon) drew 5 and 4 (LEARNINGS, 2026-12-14). Add one only when it costs nothing; don't expect comments from it.
7. **The format sets the base rate; the idea sets the outlier.** Across all 199 discover reels ≥ 3 days old, the share of outliers by caption type:
   - "what if" titles: 47% (n = 15)
   - "Part N" serials: 43% (n = 14)
   - "In this town/world" titles: 36% (n = 36)
   - everything else: 25% (n = 134)

   All of these are weak signals.

**Pace targets by format** (medians of refs + sample):

| format | length | wpm | avg shot | s per beat | hook ends |
|---|---|---|---|---|---|
| In-this-town/world rule story | 95–160 s (median 122) | 255–265 | ~2.1 s | ~12 s | ≤ 3 s |
| second-person escalation | 28–40 s (median 31) | 270–290 | ~1.6 s | ~3.5 s | ≤ 3 s |
| what-if | 95–125 s | 150–200 + pauses | ~3.2 s | ~9 s | ≤ 2.2 s (≤ 9 words) |
| mystery serial | ~120 s | ~215 | ~1.9 s | ~15 s | ~4 s |

## B. Hook formulas (sentence one = the whole premise, ≤ 13 words, done by ~3 s)

1. **Rule + everyday act + cost.** "In this town, if you [everyday act], [physical consequence]."
   - "In my town, if you pull the plug while you're still in the bath, you go down the drain with the water." (5.2×)
   - "In this town, if you wink at someone, your winking eye sees what they see…" (25.7×)
   - "In my town, if you walk with your eyes closed, you go right through walls." (11.8×)
2. **Rule on something everyone wants** (time, love, memories, a wish), with a number when there is one.
   - "In this town, everyone is born wearing a watch." (28.5×; line 2 adds the countdown)
   - "In this world, you can sell your memories." (30.3×)
   - "In this world, on your 30th birthday, you get one wish, and it always comes true." (23.6×)
3. **A body or feeling the viewer has right now, said crudely.** Escalation format.
   - "You're drunk as f***, you lay down, and the whole f***ing room is spinning." (14.5×)
   - "It's so f***ing cold out, your nipples could cut glass." (12.1×)
4. **A secret the narrator can't react to.**
   - "Every morning on the way to school, my crush tells me she loves me." (23.6×)
   - "My crush can read minds, and she sits right next to me." (4.9×)
5. **What if + a superpower over an everyday annoyance**, then pay the cost.
   - "What if you could skip the hard parts of your life?" (16.0×)
   - "What if you were always lucky?" (9.8×)
6. **A news hook, only when the event is the everyday act** (everyone is waiting for it, or taking the day off for it).
   - "GTA 6 is out Thursday, and you can't wait three f***ing days." (ref23, 1.5×)

**Hooks that sit at the median:** they're just as short and clear but describe an exotic system.
- "In this world, every skill you learn becomes a glowing tool."
- "In this world, if you run a loop around something, it's yours."
- "In this kingdom, AI has taken over humanity."

To check a hook, ask: *could a viewer have felt this today?* If not, move the rule onto something they did today.

## C. Beats and escalation

**Rule stories (~10 beats, one every ~12 s):**
1. The rule, plus one physical consequence (0–8 s).
2. 3–5 one-line gags of the town coping, each a picture.
   - "Grandmas ride zip lines to the grocery store."
   - "Our gym teacher ran the fire drill with his eyes shut. He's still in the gym wall. We play dodgeball around him."
3. "And then there's me": the narrator's flaw or shame.
4. A loved one plus an inciting day.
5. The rule turns deadly.
6. The narrator pays a permanent cost or uses a loophole of the rule.
7. A twist or callback.

**Escalation chains (~9 beats, one every ~3.5 s).** Each fix must cause the next, bigger problem. That's the engine.
- creator A: "So you grab the headboard. Now the bed spins like a record and [flings] her out the window." (profanity removed)
- Every beat has three parts: the fix ("So you…"), a physical image, then the backfire ("Now…" / "Wait, f***.").
- Stakes go up in scale: room → town → country → planet → time ("You killed the f***ing dinosaurs").
- Use 1–3 "wait" resets (ref23 has three). Put the last one 5–8 s before the end.

**Absurdity jumps** should be one notch further than expected but still literal. Good jumps turn a metaphor or idiom into a real thing:
- "sleep like a log" → you wake up on a logging truck
- "the elephant in the room"
- "nipples could cut glass" → you carve an igloo with them

**Runners:** one recurring object or character that comes back 2–4 times and is the final payoff.
- outliers: the alligator, potatoes, "70 years"
- our grandma reel: "Am I going to be okay?"

**Joke or shock density:** escalation reels land a gag or shock about every 3.5 s (~2.9 per 10 s). Rule stories land a beat about every 11–12 s (~0.9 per 10 s), with the gag montage up front at ~1 gag per 3 s.

## D. Endings and CTA
- **The last line is ≤ 10 words, a picture, and either flips the hook or closes the runner.** Examples:
  - "In this town, if one house falls, we all pick it up." (flips the hook)
  - "Except our old mayor, whose name starts with Z."
  - "That's when I realized I was dead too."
  - "Now the whole planet's your upstairs neighbor."
- **Never** end on a moral, a "subscribe for more", or an ad. All of those appear only in controls, apart from one serial.
- **A sentence cut that loops** ("…and it's all because") appears in both groups. It's neutral; use it only if the first line completes it.
- **Choice CTA** ("Comment A or B", "Team X or Team Y?"): put it after the punchline, as a single short line.
  It raises comments on other creators' reels (rule A6), not reach; on ours it has drawn almost none (A6, six reels).
- **Escalation reels close on the tag line** (a two-word sarcastic sign-off for creator A). A recurring tag of our own works the same way. Don't copy theirs.

## E. Rubric: score a lines.txt (0–10 per criterion; weight × score, total out of 100)

| # | criterion | weight | 10 looks like | 0–3 looks like |
|---|---|---|---|---|
| 1 | **Universal premise** | 2.0 | an everyday act or feeling the viewer has had (sleep, lie, cold, crush, neighbour, birthday) | an insider or exotic system (IPO lockup, h-index, an invented game mechanic) |
| 2 | **Hook** | 1.5 | the whole premise plus a physical consequence in ≤ 13 words (≤ 3 s), spoken on frame 1, a picture in it | a setup, a quote that needs context, a premise not finished until line 2–3 |
| 3 | **Ingredient stack** | 1.5 | 2 points per code present (loved one, death or cost, twist, rule pays off, early gags, shame, echo), max 10 | 0–1 codes |
| 4 | **Escalation engine** | 1.0 | each beat is *caused* by the last fix; scale grows; 1–3 resets; on pace for the format | a list of unrelated orders or events; the same scale throughout |
| 5 | **Image density** | 1.0 | every line has something to draw plus a change; 0 boring lines | 10 minus 2 per boring line (detector below) |
| 6 | **Ending** | 1.0 | ≤ 10 words; twist or callback; a picture | a moral, an explanation, an ad, a fizzle |
| 7 | **Emotional core** | 1.0 | someone we love is at stake, or the narrator pays a cost | nobody to care about |
| 8 | **Rule payoff** | 0.5 | the line-1 rule or runner causes or solves the climax | the climax ignores the rule |
| 9 | **Comment driver** | 0.25 | an ambiguous twist or a one-line choice | nothing to argue about |
| 10 | **Pace fit** | 0.25 | words ÷ 255 wpm lands in the format's length band (table above) | 2× outside it |

A score of 75 or more is ready to make. 60–74 means rewrite the weakest two criteria. Under 60 means change the premise, not the lines.

**Boring-line detector.** Flag a line if any of these is true. `grade_script.py` catches 1 and 2 mechanically (marked `!` and `~`); 3–5 need reading.
1. **No picture:** at most 1 concrete noun, no number, no name ("You jump.", "Everything changed.").
2. **A mundane action with nothing odd in the same line** ("So you go home and lock the door.").
   - It's OK *only* as a setup that the very next line breaks within ~2 s.
3. **No consequence:** remove the line and nothing later changes.
4. **A genre stock image** with no twist of ours: "Dead end. Helicopters everywhere." "Two hundred cop cars."
   - Fix it by adding the runner ("…one is driven by the alligator").
5. **It explains what the picture already shows**, or states the feeling ("I was so scared").

Fix a flagged line by adding a thing we can see, a number, or what it costs, or by cutting it.

## F. What to make next (in order)
1. **A horror rule story on an everyday act.** It's our best result (door: 2,934 views), and horror plus everyday acts drives the strongest outliers.
   - Candidates: something happens if you pull the bath plug, wink, stretch, sneeze, or count sheep.
   - Use the ref1 structure: rule → gags → loved one → cost → twist. Length 95–125 s.
2. **An emotional "life currency" rule story** (time, memories, days, a wish, lives) with a loved one and a permanent cost.
   - Grandma (1,912 in 16 h, 48% completion, our best retention) is this type.
   - 6 of the 12 top outliers are this type: memories, death watch, wish, lives, Halloween dead, the bell.
3. **A second-person escalation on a bodily or everyday annoyance**, 30–40 s, where each fix causes the next problem.
   - Examples: hiccups, a stubbed toe, a phone at 1% battery, a group chat, a sneeze in a quiet room.
   - Our only test (stole-the-car, 151 views) was not universal: car theft isn't something viewers did today. The format isn't disproven yet.
4. **News hooks** (GTA 6 week): only frame them as an everyday act around the event (calling in sick, partners, waiting).
   - Our GTA town montage got 1,428 views; ref23 got 1.5× its creator's median. They decay within days.
5. **Avoid:** insider tech humour (IPO, total comp: bottom three of ours), exotic world-building without a loved one (planets, a jump-rope world), and serial parts unless we already have a hit.
