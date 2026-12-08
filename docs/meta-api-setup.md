# Tutorial notes: connecting the Instagram (Meta) API for the reel analytics loop (2026-11-22)

Source notes for a future X/Twitter tutorial on how we make reels with Claude Code and use real Instagram
stats to decide what to make next (a "hill-climbing" loop).

## Why connect the API

- Without data we're guessing. Our best reel had 84 likes and we couldn't say why it beat the others.
- The API returns per-reel numbers the app only shows one at a time: views, reach, average watch time,
  3-second skip rate, shares and saves. Watch time and skip rate are the numbers that matter: they show
  where people leave.
- `ig_stats.py pull` saves a snapshot every time it runs. Pulling at ~24 h and ~72 h after a post lets us
  compare reels at the same age.
- Each of our reels is tagged with its attributes (format, hook type, length, words per minute, cut rate,
  voice, music yes/no). `ig_stats.py report` groups the stats by those tags, so it can say things like
  "horror format gets 2.3x average views" or "this reel loses 56% of viewers in the first 3 s".
- That's the hill-climbing loop: make a reel → post it → pull stats → keep what worked, change one or two
  things → make the next reel.
- Later the same token can post for us (`instagram_content_publish`), but only after a human approves
  each reel. Nothing posts automatically.

## Steps to connect (what actually worked, Nov 2026)

Meta changes this flow often. These are the exact steps that worked for us, including the traps.

1. **Make the Instagram account Creator or Business.** In the Instagram app: Profile → ☰ → Account type
   and tools. Personal accounts have no API access.
2. **Go to developers.facebook.com/apps**, not the docs pages. Log in with Facebook and register as a
   developer (free).
   - Trap: the docs pages list "Instagram Graph API" and "Instagram Basic Display API" and there's no
     login button. Basic Display was shut down; ignore it.
3. **Create app** and pick only one use case: **"Manage messaging & content on Instagram"** (Instagram API).
   Leave Facebook Login, Pages, Ads, Threads and WhatsApp unchecked.
4. **Use cases → Customize → Permissions and features.** Click **+ Add** on:
   - `instagram_business_basic` / `instagram_basic` (profile and media list)
   - `instagram_business_manage_insights` / `instagram_manage_insights` (stats; the important one)
   - `instagram_business_content_publish` / `instagram_content_publish` (optional, for posting later)
5. **Open "API setup with Unified login".**
   - Trap: new apps no longer get "API setup with Instagram login". Meta shows "not available for newer
     apps", and Unified login replaces it.
   - It requires a **business portfolio** (free). Create one at business.facebook.com/overview → Create a
     business portfolio (name + email). Skip business verification; that's only for public apps.
6. **Add yourself as an Instagram Tester.** App roles → Roles → Add people → **Instagram Tester** → your
   Instagram username.
   - Accept the invite on the **web**: instagram.com/accounts/manage_access/ → Tester invites → Accept.
   - Trap: the phone app's "app connections" screen only lists things like Gmail and Calendar. The
     invites aren't there.
7. **Step 1 "Configure your app" → Create new configuration.** Login variation General; access token
   System-user access token (it **never expires**); asset: your Instagram account. Make sure the insights
   permission is included. If asked for a redirect URL, `https://localhost/callback` is fine. Select the
   configuration.
   - Trap: "Select a configuration in Step 1 before generating an access token."
8. **Step 2 "Generate access tokens" → Generate token.** Check it at
   developers.facebook.com/tools/debug/accesstoken. You want Type: System User, Expires: Never,
   Valid: True, and Scopes that include insights.
   - Paste the token into the debugger's text box. Putting it in the URL leaves it in browser history and
     screenshots.
9. **Store the token on your machine only** (never in chat, git or screenshots). In a normal terminal:
   ```
   cd ~/roblox-reel && read -rs "?Paste token, then Enter: " T && echo "IG_TOKEN=$T" >> .env && chmod 600 .env
   ```
   - Trap: Claude Code's `!` prompt can't read hidden input. `pbpaste` works there, but it's easy to save
     the command text instead of the token if the clipboard changed. Check that the length is about
     250 characters and it starts with `EAA`.
10. **Test:** `python3 reelkit/insights/ig_stats.py whoami`, then `pull`, then `report`.

## The technical gotcha (worth a tweet on its own)

- Unified-login system-user tokens start with **`EAA…`** and only work on **graph.facebook.com**.
  graph.instagram.com rejects them with "does not contain a valid app ID" or "Cannot parse access token".
- Find the Instagram account through **`/me/assigned_instagram_accounts`**, then call `/{ig-user-id}/media`
  and `/{media-id}/insights`.
- The insight metrics in use: views, reach, saved, shares, total_interactions, likes, comments,
  ig_reels_avg_watch_time, ig_reels_video_view_total_time, reels_skip_rate.
  - Retired: plays and impressions.
- These tokens don't expire, so there's no 60-day refresh like Instagram-login tokens need.

## The rest of the loop (built the same day)

- **Production:** a shared three.js engine and set library. A new reel goes from script to first
  framing check in seconds. One command does voice (ElevenLabs) → word timings (Whisper) → SFX →
  render → Instagram audio master (-14 LUFS) → pre-send QA.
- **Pre-send QA** (`check.sh`): length, cut rate, per-shot motion score, hook-frame strength, loop seam,
  loudness, silent gaps, black or frozen frames, captions on screen. Weak reels get fixed before a human
  sees them.
- **Reference library:** every viral reel we study is measured (wpm, cuts/sec, hook line, structure,
  likes) and grouped into 8 formats with fill-in templates. Rules taken from it:
  - start talking on frame 1
  - about 260 wpm
  - a cut every 2 s
  - end on a callback to the opening
  - -14 LUFS
- **Hook A/B:** render 2–3 alternate first 2.5 s, splice them onto the same reel and post as Instagram
  trial reels. The one that holds viewers best becomes the main post.
- **Analytics:** `ig_stats.py`, as above.

## First real results (2026-11-22, for the thread)

| reel | age | views | avg watch | 3-s skip | shares |
|---|---|---|---|---|---|
| Never open the door (horror, 123 s) | 45 h | 2,918 | 43 s | 32% | 3 |
| Mars BFF (what-if, 108 s) | 42 h | 1,867 | 50 s | 30% | 15 |
| Six-seven (In this town horror, 57 s) | 19 h | 186 | 13 s | 56% | 4 |
| Stole the car (GTA-style, 55 s) | 2 h | 150 | 20 s | 23% | 0 |

- Long story reels did best: most views, most watch time, most shares.
- Six-seven's weak opening (a white flash, no subject) lost 56% of viewers in 3 s, and the QA check had
  already flagged it. That's the case for running hook A/B.

## Draft thread outline

1. Hook: "I connected Claude Code to Instagram's API so it can see which of my AI reels work and make the
   next one better. Here's the whole loop ↓"
2. Why: guessing vs data. The 56%-skip example with a screenshot of the report.
3. The Meta setup in 6 steps (the condensed list above). Call out the Unified-login and business-portfolio
   traps; people will hit them.
4. The token gotcha: EAA tokens → graph.facebook.com and assigned_instagram_accounts.
5. The production side: engine, QA, reference library, hook A/B.
6. Results so far and what changes next.
7. CTA: question, or "comment LOOP for the scripts" (only if we'll actually send them).

Notes: never show the token, the app ID or a URL containing the token in screenshots. Crop the token
debugger.
