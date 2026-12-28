# roggenwolf: script notes (2026-12-28; the owner liked the look, has not commented on the script; rough draft rendered)

audience: general (educational account; no profanity, no catchphrase)
style: 2D cut-paper silhouette (Scherenschnitt), drawn on a plain canvas; built with `reelkit/papercut`

"Corn" in the quote is the older English word for grain, not maize. Pronounced roughly ROG-en-volf.

| shot | source | confidence |
|---|---|---|
| hook, warning | Frazer, The Golden Bough, "The Corn-Spirit as an Animal": https://en.wikisource.org/wiki/The_Golden_Bough/The_Corn-Spirit_as_an_Animal . Contents of Mannhardt's 1865 book agree (sections II, IV): https://diglib.uibk.ac.at/download/pdf/3865633.pdf | good |
| flowers | German Wikipedia citing Mannhardt pp. 19 f.: https://de.wikipedia.org/wiki/Roggenwolf | second-hand |
| souls (cut from the script 2026-12-28) | same page, citing Mannhardt p. 45. Original page not read | second-hand, weakest line |
| reapers, corner | Mannhardt contents: the wolf is seized as the last stalks are cut, last sheaf called Roggenwolf (link above) | good; "smaller and smaller" is our staging |
| afraid, bite, meat | Frazer (Mecklenburg; Rügen, "for which she receives a large piece of meat") | good |
| letters, replies | 150,000 in 1865: https://en.wikipedia.org/wiki/Wilhelm_Mannhardt ; about 2,500 returned: https://dewiki.de/Lexikon/Wilhelm_Mannhardt ; book dated 1865: Innsbruck scan above | good |
| spike, tooth | Mannhardt contents: "Wolf, Wolfszahn" as names for Mutterkorn (ergot) | good |
| ergot | Royal College of Physicians of Edinburgh paper: https://www.rcpe.ac.uk/sites/default/files/lee_8.pdf | good |
| honest | No source found that shows the legend came from ergot, so the script says it is unknown | our reading |

Not used: iron-teat and butter-churn details belong to the Roggenmuhme (rye aunt), a different spirit.

## Owner feedback
- 2026-12-28, on draft 1: "I don't like the voice but happy with the pacing it should be more suspenseful and a bit more dramatic".
  Draft 2: voice am_fenrir pitched down (was bm_george), pauses before reveals, same length (75.6 s), dark score
  (`reelkit/audio/darkbed.py`, was folkbed), vignettes, and a last shot where eyes open in the rye (our invention, not folklore).
- Render with `MUSIC=music/roggenwolf/bed.wav MUSIC_LUFS=-22` (sounds.py writes the bed).
- 2026-12-28: "I like voice B british" (bm_lewis). Final: 77 s, speed 1.14 to keep the approved pacing. After align_words.py run fix_words.py.
