# Daily reel loop

One run of the loop, top to bottom. It is started every day by `reelkit/daily_run.sh` in a headless Claude session, or
by hand with `reelkit/loop.sh run`. The loop works on one reel at a time and stops twice per reel for the owner:

1. **Script stop.** The script and its notes are written, nothing is voiced or built. The owner approves or rejects.
2. **Post stop.** The video is rendered, checked and captioned. The owner approves (which posts it) or rejects.

The run never posts, approves or rejects. `reelkit/loop.sh approve|reject` are the owner's commands and refuse to run
inside the loop. Never call `ig_post.py` from a run. Never ask a question: nobody is there. Stop at the first owner
stop you reach and write the summary (last section).

Each step has a name. The run's prompt lists the enabled steps; skip the others. Fewer steps cost fewer tokens:
`STEPS=measure,learn reelkit/daily_run.sh` only measures. Every run's tokens, cost and seconds are appended to
`logs/loop_runs.jsonl`.

| step | what it does | model tokens |
|---|---|---|
| `measure` | pulls stats, writes postmortems | none (scripts), plus reading their output |
| `learn` | fills each new postmortem's Reading, updates LEARNINGS | small |
| `script` | specifics sheet and script for the next reel | medium |
| `build` | voice, scene, render, QA | the large one |
| `critic` | cold-watch critic on the render | see README, "What costs tokens" |

## 0. Where things stand

`reelkit/loop.sh status`. The state of each reel is one line in `library/queue.txt`. Act on the first that applies:

| stage | this run |
|---|---|
| `script-waiting` or `built-waiting` | The owner has not answered. Do `measure` and `learn` only, then stop. Do not start another reel. |
| `script-rejected` | Read `reels/<name>/feedback.txt`. Rewrite the script (step 3), or replace the premise if the feedback rejects the idea. |
| `script-approved` | Build it (step 4). |
| `post-rejected` | Read `reels/<name>/feedback.txt`, fix the video (step 4 from the affected shots), back to the post stop. |
| `posted` with no row in `library/reels.csv` | Record it (step 6). |
| nothing in flight | Write the next script (step 3). |

## 1. `measure` (scripts, no model step)

```
source .venv/bin/activate
python3 reelkit/insights/ig_stats.py pull          # HTTP 403 code 4 = rate limited: skip, use the existing results
python3 reelkit/insights/ig_stats.py comments
python3 reelkit/insights/ig_stats.py report
python3 reelkit/insights/yt_stats.py pull          # YouTube Shorts; skip if no .youtube/request.token
```

For every posted reel that has passed 24 h or 72 h since its last postmortem (or has none):
`python3 reelkit/insights/ig_stats.py postmortem --reel <name>`. It writes `reels/<name>/postmortem.md`.
If the reel is also on YouTube, then `python3 reelkit/insights/yt_stats.py postmortem --reel <name>` adds a YouTube section
(YouTube views, likes, shares and watch time next to the Instagram numbers).

## 2. `learn`

For each postmortem written in step 1, read it next to the reel's `script_notes.md` and fill in its "Reading": which
choices the outlier metrics point to, and what else changed at the same time. Then update `library/LEARNINGS.md`:
revise "Current beliefs" (do not just append), mark a belief backed by one reel as a hint, close finished experiments,
add one dated log line. If a result contradicts a rule in `library/PLAYBOOK.md` or a line in `docs/AUDIENCES.md`,
change that line and cite the reels.

## 3. `script` → owner stop 1

Follow `reelkit/docs/script_lab.md` in full. In particular:

- First refresh what is working now: `python3 reelkit/insights/ig_stats.py discover --add 3` (tracked creators in
  `library/creators.txt`, ranked by views against each creator's median; `--add` saves up to 3 fresh outliers, at least
  3x median and at most 7 days old, as references). Fill the TODOs of every new `library/REFERENCES.md` entry from its
  sheet and transcript before writing premises. (Added 2026-12-19: the harness missed semigenius's tape reel because
  discovery had not run for 7 days and ranked that creator by hidden likes.)
- Pitch 3–5 different kinds of idea, unscored (script_lab step 2), pick one, and list the others in `script_notes.md`
  under `## Premises` so the owner can swap. Write one draft, then the cold read (step 4).

- Pick the audience profile (`docs/AUDIENCES.md`) and say why. Change one or two things from the current best reel in
  LEARNINGS, and name them: that is what this reel tests.
- For a `general` reel, build the specifics sheet with the `find-specifics` skill before any premise. It generates and searches fresh each time and
  reads earlier reels' notes about the same group so details are not repeated.
- Write `reels/<name>/lines.txt` and `reels/<name>/script_notes.md` (audience, what it tests, the searches run, and
  for every detail where it came from: owner / URL / model memory, unverified / made up).
- If a `reels/<name>/feedback.txt` exists, the new draft answers every line of it. Say how at the top of the notes.

Then `reelkit/loop.sh set <name> script-waiting` and stop. Do not generate voice or build anything.

## 4. `build` (only after `script-approved`) → owner stop 2

Follow the `make-reel` skill (`.claude/skills/make-reel/SKILL.md`) from its build step: find before you build, voice,
scene, review sheet, subject check, `reelkit/make_reel2.sh <name>`, `reelkit/check.sh`. One headless-Chrome job at a
time, through `reelkit/lock.sh`. Render at 1080p. If the `critic` step is enabled, run `reelkit/critic.sh <name> --runs 3`
(three separate viewers; one viewer's account varies too much between runs to act on). Fix what most of them report and the
worst of "What looks fake or cheap", re-render, and watch again. Repeat until a round brings no new fault that most viewers
report and that can be fixed. The match count is noise of a few lines, so never use it to decide whether to go on or stop.

Look at the finished video yourself across its whole length before calling it ready. If it is not good and cannot be
fixed in this run, say so in the summary and leave the stage as it is. Never hand the owner junk.

Write `reels/<name>/caption.txt` (script_lab step 6b; clean language, at least five hashtags). Then
`reelkit/loop.sh set <name> built-waiting <path to the final mp4>` and stop.

## 5. Posting (the owner, not the run)

`reelkit/loop.sh approve post <name>` uploads that video with that caption to Instagram (and to YouTube Shorts once `.youtube/request.token` exists, docs/youtube-setup.md) and marks the reel `posted`. An agent
acting for the owner in a chat session passes the owner's words:
`OWNER_SAID='post it' reelkit/loop.sh approve post <name>`. At most two posts a day, at least six hours apart:
`ig_post.py` checks the account's recent posts and refuses otherwise, saying when it is allowed (`FORCE=1` overrides, only
when the owner says so). It also refuses a video file it has posted before (by content, recorded in
`library/ig_posts.json`), even with an edited caption; `FORCE=1` again is the only override. A failed upload is safe to retry: the same command checks the earlier upload first and never
posts twice. If YouTube fails or is not signed in, `loop.sh status` says so and `reelkit/loop.sh retry yt <name>` finishes it.

## 6. Record (first run after a reel is posted)

Add its row to `library/reels.csv` (`story_dir`, `length_s`, format, hook_type, `ig_media_id`, permalink, and tags
that name what was different about it), log the caption in `library/captions.csv`, add the experiment to LEARNINGS,
and harvest reusable pieces into `reelkit/` with a
line in `reelkit/docs/KIT.md`. Commit locally on a branch; do not push.

## Run summary (the last thing every run writes)

Five lines at most: what was measured, what changed in LEARNINGS, what was written or built, what is waiting for the
owner with the exact command to approve it, and anything that failed with its error.

## How it runs

`reelkit/loop.sh install` adds the launchd job `com.reelkit.reel-loop`, which starts `reelkit/daily_run.sh` at 10:43
every day (`LOOP_HOUR` / `LOOP_MINUTE` to change it): a headless `claude -p --permission-mode auto` session, kept
awake with `caffeinate`, logging to `logs/daily-<date>-<time>.log` and `logs/status.txt`, with a macOS notification at
the start, at each owner stop and at the end. Control: `reelkit/loop.sh status|log|run|stop|pause|resume|uninstall`.
