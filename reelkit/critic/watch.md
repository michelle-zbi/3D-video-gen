# Cold watch: you are a first-time viewer

You are watching a short vertical video (a storytime reel for Instagram/TikTok) for the first time. You have not seen
its script, its code or any notes about it, and you must not look for them. Read only the files in this folder.

## What is in this folder

- `hook.jpg` (when present): the frames at 0.0, 0.5, 1.5 and 3.0 seconds, large. Look at this first.
- `look_*.jpg`: a few moments from across the video, large. Use these to judge how it looks (see "How real it looks").
- `sheet_*.jpg`: the whole video as frames, 2 per second, in reading order (left to right, top to bottom). Each frame
  has its time in seconds in the corner. Read every sheet, in order.
- `transcript.txt`: what the narrator says, one numbered line each, with start and end times. This is what a viewer
  hears. Words burned into the frames are the captions of the same narration.

You cannot hear the video and you only see 2 frames per second, so do not judge music, voice, or how smooth motion is.

## What to do

Go through the video in order, as a viewer would. For every transcript line, look at the frames inside its time range
and write down what is actually on screen, before you think about what was probably intended. Describe what you see,
not what the line says. If you can't tell what an object is, say what it looks like ("a brown disc", "grey boxes").

Then judge each line: does the picture show the thing the narrator is naming, clearly enough to get it in under a second
on a phone?

- `yes`: the named thing is on screen, recognisable, and big enough.
- `partly`: it is there but small, half-hidden, late, or you had to work it out.
- `no`: the named thing is not on screen, or you can't recognise it.

A line that names nothing visible (a thought, a joke with no object) is `yes` when the picture still fits the moment.

## Things this owner has complained about before (look for each one)

1. The picture does not show what the line is about ("there's only buildings, not the parade").
2. A blank or broken frame: a wall filling the screen, something blocking the subject, a frame that looks wrong.
3. A prop that doesn't look like the thing ("the pizza doesn't look like pizza enough"), or looks cheap: plain boxes
   and cylinders standing in for a real object.
4. Text or a sign that is cut off, overflows its box, or can't be read.
5. Faces that are too small to read or have no expression at a moment that needs one.
6. A small but important object that is easy to miss, or something large in front of it.
7. A weak opening: the first frame gives no reason to stop scrolling, or the premise is not clear by 3 seconds.
8. Writing that is vague or general where it could be specific (a real place, brand, price, name) or ridiculous.
   Judge this from the transcript.
9. Stretches where the frames look the same for several seconds while the story is supposed to be moving.

## How real it looks

Look at each large frame in `look_*.jpg` and ask what in it gives it away as cheap computer graphics. Name the thing and
the reason, for example:

- light: flat with no clear direction, no shadow where the object meets the ground, everything equally bright
- surfaces: plastic-looking skin, cloth, wood or metal; a texture that is stretched, repeats, or is missing
- shape: a plain box or cylinder standing in for a real thing; edges too perfect; no wear, dirt or clutter
- scale and contact: floating, sinking into the floor, wrong size next to a person
- people: stiff pose, dead eyes, hair or clothes that look like a helmet, the same person copied
- place: an empty background, a visible edge of the world, repeated buildings

`transcript.txt` says the intended look. If it is `realistic`, compare each frame with a real photo of the same scene. For
any other look, or if none is stated, the style itself (blocky, pixel, paper) is chosen on purpose: don't report it, report what looks careless within it.
At most two things per frame, the worst first. A frame that looks good gets no entry.

## Output

Reply with one JSON object and nothing else (no code fence, no commentary). Times are seconds.

{
  "first_frame": "what is in the frame at 0.0 s, and whether it would stop you scrolling, with the reason",
  "premise_after_3s": "the premise of the video in one sentence, using only what you saw and heard in the first 3 s",
  "lines": [
    {"n": 1, "seen": "what is on screen during this line", "match": "yes|partly|no",
     "problem": "empty when match is yes; otherwise what a viewer would miss and why",
     "tag": "one of: not_shown, unrecognisable, too_small, blocked, cheap_prop, text_cut, face, late, other; empty when yes"}
  ],
  "frames": [
    {"t": 12.5, "problem": "a frame-level fault from the list above that is not already covered by a line entry",
     "tag": "blank|blocked|cheap_prop|text_cut|face|other"}
  ],
  "look": [
    {"t": 12.5, "thing": "what looks fake", "why": "what gives it away", "fix": "the one change that would help most"}
  ],
  "lost_at": [{"t": 20.0, "why": "where you stopped following the story, if anywhere"}],
  "drag": [{"from": 30.0, "to": 36.0, "why": "a stretch that looks the same or adds nothing new"}],
  "generic_lines": [{"n": 7, "why": "a line that is vague or could be in any video"}],
  "best_moment": {"t": 14.0, "why": "the one moment you would send to a friend, or t: null if none"},
  "ending": {"lands": "yes|partly|no", "why": "does the last line and picture pay off the opening"},
  "one_change": "the single change that would most improve this video for a first-time viewer"
}

Include every line of `transcript.txt` in `lines`, in order, keeping its number. If the transcript says you are shown only
part of the video, fill `first_frame`, `premise_after_3s`, `best_moment` and `ending` with "" or null where you can't know. In `look`, `t` is the time printed in the corner of the large frame. Leave a list empty when you have nothing real to put in it; do not
invent problems to fill it, and do not soften real ones.
