---
name: study-video
description: Learn the pacing of an existing video or post (TikTok, Instagram reel, YouTube Short, tweet) and write our own version of the idea with the same rhythm. Use when the owner sends a link or screenshot and says "make something like this", asks what is trending, or asks why a video's pacing works.
---

# Study a video, then make our own

Take the rhythm, the format and the kind of idea. Never take the wording, the characters or the footage.

## 1. Get something to study
- **A link from the owner** comes first; both of our hits (santacon, figuring) started from a post they pasted.
- **Nothing sent:** look for videos that beat their own account's usual numbers.
  - TikTok and YouTube: `python3 reelkit/insights/outliers.py` (accounts in `library/watch_accounts.txt`, or pass URLs).
  - Instagram: `python3 reelkit/insights/ig_stats.py discover` (accounts in `library/creators.txt`).
  - Offer the owner three to five links with one line each, and study the ones they laugh at.
- There is no free feed of "what is trending" for any of these: TikTok shows about three hashtags without a login,
  Meta's hashtag search needs app review, X charges per post read.

These sites are blocked in the cloud container. Run steps 1 and 2 on the owner's Mac, or ask for the video file.

## 2. Measure it
`reelkit/insights/add_ref.sh <link>` downloads, transcribes and measures it, and prints a beat map next to santacon and
figuring. A text-only tweet is saved with `tweet.py`; it has an idea and a joke order, but no timing.
A file you already have: `python3 reelkit/insights/analyze_ref.py <video.mp4> --out library/refs/<name>`, then
`python3 reelkit/insights/pacing.py map library/refs/<name>`.

## 3. Say why it moves the way it does
Read `beats.md`, `sheet.png` and `transcript.txt` together, then write five lines in `script_notes.md`:
1. When is the whole situation clear, and what is on screen at that moment?
2. When does the character do the stupid thing (the first real turn)?
3. What is the longest stretch where nothing changes direction, and what carries it?
4. Where are the short hits and the silences, and what comes right after each?
5. How long is the ending after the last turn, and what does it repeat from the opening?

The tool guesses roles from the first words of a sentence ("wait", "so", "then"). Correct them by reading.

## 4. Write ours into that shape
- `python3 reelkit/insights/pacing.py brief library/refs/<name>` prints one slot per sentence: when, how many words, what
  it does. Fill the slots with a new premise and our own specifics (`find-specifics`), then follow `script_lab.md`.
- `python3 reelkit/insights/pacing.py check reels/<name>/lines.txt --like library/refs/<name>` lists where the draft's timing differs.
  Fix a difference only if it reads worse aloud. A draft has no pauses yet; run it again once the voice exists.
- Good timing does not rescue a weak idea. Neither average speed (PLAYBOOK A3) nor where the turns, pauses and short lines
  fall clearly separates hits from ordinary reels in our sample (`pacing.py evidence`, 33 vs 23 reels, 2026-12-30). Use a
  beat map as a shape to write into, never as a reason a reel will do well.
- Cut counts come out far too low when a video hides its cuts in fast camera moves, and turns that don't open with a turn
  word are missed. Check both against `sheet.png` and the transcript.

Record the link in `script_notes.md` with what was borrowed ("rhythm and format", never lines).
