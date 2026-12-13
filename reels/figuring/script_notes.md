# figuring: script notes (2026-12-13)

audience: general
style: roblox
format: 2nd-person escalation chain (FORMATS #3), same structure as `santacon`; not tied to an event day
status: script approved by the owner 2026-12-13 (ending rewritten once after "the last 4 2 or so lines is not great": dad on the next stool replaced "you become the ranter")

## Steps taken

1. Owner pasted a post by a Murray Hill account (a date who rants about capitalism while her parents pay her West
   Village rent) and asked for a video from it. Details taken, wording not.
2. Read `reels/santacon/script_notes.md` and LEARNINGS ("hold the structure, change one thing"). What changes here:
   no event day. Structure, audience, profanity and NYC specifics are held.
3. Specifics search (find-specifics skill), below.
4. One script written (not three: the owner supplied the premise), graded with `grade_script.py`: 0 `!`, 0 `~`.

## Specifics

### From the owner's paste
- a 15-minute rant about capitalism (script: "fourteen minutes")
- nobody should have to work 40 hours a week
- "figuring things out"
- parents pay $4,200 a month, West Village apartment
- dad works in private equity
- guys she meets in NYC don't make enough money
- the teller is a Murray Hill guy

### From the web (West Village girl coverage, 2025)
- Cartier Love bracelet, Pilates, spritzes — https://emiliapetrarca.substack.com/p/dissecting-the-west-village-girl
- Solidcore, matcha — the Squarespace-hosted essay "The West Village Girl Isn't the Problem" (search result 3)
- white baby tee, blue jeans, ballet flats (costume, not spoken) — https://www.highsnobiety.com/p/gen-z-uniform-dressing-personal-style/

### From the model's memory (unverified; owner to strike any that are off)
- Hinge as the app (cut from the hook for length; may return on screen)
- Perry Street as the West Village address
- Greenwich (Connecticut) as where a private-equity dad lives
- the fleece vest as the Murray Hill finance uniform
- a deck, "burn", "zero revenue", VP: the finance words
- Folgers as the cheapest possible coffee
- laying off a floor over Zoom; mom Venmoing the rent

### Made up
- the $19 spritz, "third" spritz, the one-bedroom, rent rising to $9,000, By Monday / March / June / August

### Chains
- dad in private equity → private equity buys money-losing things → she loses $4,200 a month → he acquires her →
  cost cuts → a 40-hour job → she is good at it → fires dad → owns the street → raises the rent → lays you off
- you (vest, Murray Hill) → laid off → mom pays your rent → you are "figuring things out" → you give the rant

### Checkable facts
- West Village one-bedroom median was about $5,500–5,900 in mid-2026 (PadMapper, RentHop), so $4,200 is cheap for a
  one-bedroom; it is the owner's number and is kept — https://www.padmapper.com/apartments/new-york-ny/west-village ;
  https://renthop.com/average-rent-in/west-village-new-york-ny

### Searches run, and what they found
| where | query | found |
|---|---|---|
| earlier notes | grep "murray hill / west village" in reels/*/script_notes.md | santacon only |
| meme pages (Meta API, 11 accounts, 284 posts) | west village, private equity, trust fund, figuring, capitalism, parents pay, nepo | nothing on topic |
| web, extended | "West Village girl" starter pack stereotypes reddit run club Aritzia matcha parents pay rent | essays on the 2025 "West Village girl" piece: bracelet, Pilates, Solidcore, matcha, spritz, baby tee, ballet flats |
| web, extended | site:reddit.com West Village "parents pay" rent "figuring it out" trust fund ... | no Reddit threads; political news only, unused |
| web | West Village one bedroom median rent December 2026 | the rent range above |

## Build plan (approved 2026-12-13): where each piece was searched and what was used

| piece | catalog (`find.mjs`) | Polyfork | wider web | used |
|---|---|---|---|---|
| West Village / Murray Hill streets | `sets/plate.js` plates | - | - | new plates `wv_nw`, `wv_high` (near Perry St, golden hour), `mh` (Third Ave, twilight) |
| bar | kitchenBar, stoolBar, tableRound, chairRounded | Fonda Bar Counter Run, Bar Stool | - | Polyfork counter + stools, Kenney table/chairs; bottle shelves are primitives |
| spritz | cocktail (a martini glass), glass-wine | - | - | glass-wine made clear + an orange drink |
| laptop, desks, screens, sofa, boxes, cup, can | Kenney furniture-kit / food-kit | - | - | catalog |
| gold bracelet | nothing | Clockwork Cuff Bracelet (steampunk, wrong look) | - | hand-built gold band, `E.handmade` |
| pilates reformer | nothing | nothing | Poly Haven/OGA: none; Sketchfab downloadable search: none; Meshy CC0 page blocks fetches | hand-built `makeReformer` in `reelkit/props/gym_props.js`; owner asked to check it |
| cheques, slides, video-call grid, FOR RENT sign | custom text | - | - | `textPanel` |
| Greenwich house | kenney/city-kit-suburban/building-type-b | - | - | catalog |
| costumes | `chars_detail` outfits: waistcoat (the vest), suit, tshirt | Office worker (faceless) | - | our cast |

Voice: local Kokoro `am_michael`, same settings as santacon (no ElevenLabs credits). No music yet.

## Build and QA (2026-12-13)
- Voice: local Kokoro `am_michael`, 50.4 s. Sound: library sounds only (`sounds.py`, written by an Opus subagent), no music bed chosen.
- Final render 1080p: check.sh 84/100. Its one FAIL ("camera against geometry", 17.6-20.9 s and 26.1-26.7 s) was looked at frame by frame: these are the dark deck slides and the dark studio, not a blocked lens.
- Subject check: 13 pass, 8 warn, 0 fail (warns: the table hides seated legs; slide rows "blend").
- Cold watch, two runs: 18/21 then 19/21 lines matched. Fixed from it: "14:00" read as 2 pm -> "14 MIN"; opening now starts on her face; bar sign says "west village"; Greenwich sign raised clear of dad's arm; office dressed; slide rows no longer cropped; reformer shot from above; rent sign and cheque lifted out of the caption band; stool sitters' shoe soles no longer face the lens.
- Left as is: the vest reads as a dark-fronted shirt in close-ups; the coffee can says COFFEE, not the brand; the firm sign is cropped on the first frame of `dad`.
- Asset check prints `BUILT bar` / `BUILT stool`: name matches on the shelf boxes and the `barStools` function. The counter and stools are Polyfork models.
- Unused: plates `wv_sw`, `wv_ne`, `mh`; Polyfork `clockwork-cuff-bracelet-e6123f`.
- Caption knob tested: cta = share (santacon had none).

## Cost (2026-12-13, `session_cost.py`, counted up to the vest and spritz fixes)
- One session, 1 h 07 min of working time: 160,568 output tokens, 639,244 fresh input tokens, 20.9 M cached re-reads. That includes one Opus subagent (sound cues, 14,804 out) and two cold-watch critic runs (12,129 out).

## Music (2026-12-13)
- Owner: "yes i want a music bed generally". Bed: "Backbay Lounge", Kevin MacLeod, incompetech.com, CC BY 4.0 (credit line is in caption.txt). File: gitignored `music/beds/backbay_lounge.mp3`. Render with `MUSIC=$PWD/music/beds/backbay_lounge.mp3 reelkit/make_reel2.sh figuring`. Ducked to -24 LUFS; final mix -14.2 LUFS. Searched: `music/` (only the santacon song, a commercial track the owner asked for on that reel), FreePD (404), then the incompetech catalogue for lounge/bossa. Not listened to by the agent.
- Re-cut the same day (owner: "generally we want a music bed but not every reel and not all the time and not for the entire video always"; then "sure go ahead"): the bed now plays only in the bar scenes (0-8.2 s, 12.6-18.6 s, 41.0 s to the end), mixed in by `sounds.py`; the middle is voice and effects only. Render with `MUSIC=none reelkit/make_reel2.sh figuring`. Final mix -14.0 LUFS. Not listened to by the agent.
