# YouTube Shorts posting setup

`reelkit/insights/yt_post.py` posts a finished reel as a YouTube Short. The upload itself is done by
[porjo/youtubeuploader](https://github.com/porjo/youtubeuploader) (Apache-2.0, `brew install youtubeuploader`);
the wrapper turns `reels/<name>/caption.txt` into its title, description and tags, and checks that the file is a Short
(vertical or square, 3 minutes or less).

The policy (checked 2026-12-13 on the YouTube Data API revision history): since 2026-11-02, uploads from unverified
API projects are no longer forced to private, so a personal project with no audit can post public Shorts. Upload
quota is its own bucket: 100 `videos.insert` calls a day.

## One-time setup (owner, about 10 minutes)

1. https://console.cloud.google.com → create a project (e.g. `reel-uploader`).
2. APIs & Services → Library → **YouTube Data API v3** → Enable.
3. APIs & Services → OAuth consent screen (Google Auth Platform): External, app name anything, your own email.
   Under Audience, add the Google account that owns the YouTube channel as a **test user**.
   Then press **Publish app** (to "In production"). You don't need verification for your own use: you will see an
   "unverified app" warning once, and click through it. Apps left in "Testing" get refresh tokens that expire after
   7 days, which would make you sign in again every week.
4. Credentials → Create credentials → OAuth client ID → **Web application**.
   Authorized redirect URI: `http://localhost:8091/oauth2callback` (8091, so it doesn't collide with other servers).
5. Download the JSON and save it as `.youtube/client_secrets.json` in the repo root (gitignored).
6. First sign-in, from a terminal (a browser opens; pick the channel's account):
   `source .venv/bin/activate && python3 reelkit/insights/yt_post.py <video.mp4> --caption-file reels/<name>/caption.txt --privacy private --yes`
   That uploads a private test video and saves `.youtube/request.token`. Delete the test video in YouTube Studio.

## Posting

    python3 reelkit/insights/yt_post.py <video.mp4> --caption-file reels/<name>/caption.txt --dry-run   # look first
    python3 reelkit/insights/yt_post.py <video.mp4> --caption-file reels/<name>/caption.txt --yes

Once `.youtube/request.token` exists, `reelkit/loop.sh approve post <name>` posts to Instagram and then to YouTube.

**Made for kids.** The wrapper reads `audience:` from `reels/<name>/script_notes.md`: `kids` means the Short is declared
made for kids, which is what US law (COPPA) asks of content aimed at children. Made-for-kids videos get no comments,
no notification bell and no personalized ads, so "comment X or Y" calls to action do nothing there. Override with
`--kids` / `--not-kids` only when the audience line is wrong.
