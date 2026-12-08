# Render pipeline performance (measured 2026-11-25, M1 Pro 8-core, Chrome 158, ffmpeg 6.1.1)

Benchmark scene: `reels/foodcoma/scene.html` (60.3 s, 1809 frames, 1080x1920, 30 fps). The "slice" is t = 20–30 s
(300 frames). 4 workers unless noted. Harness: a copy of render_fast with per-frame timers and a CPU sampler (`ps`
over the ffmpeg processes and our Chrome process trees). It was a scratch file and is not in the repo.

## Where the time went (before)

Per frame, per worker, slice, old pipeline (screenshot JPEG q98 → libx264 crf 14 `-preset medium`):

| stage | mean ms | p50 | p90 | p99 | notes |
|---|---|---|---|---|---|
| `renderAt` (JS: shot + composer submit) | 24.6 | 16 | 44 | 224 | 12 ms when the CPU is free |
| GPU finish (1-px `readPixels` fence) | 15.5 | 14 | 21 | 40 | measured in a separate run with no encoding |
| `Page.captureScreenshot` JPEG q98 | 114.9 | 99 | 194 | 287 | 49 ms after the fence when the CPU is free; most of the 115 ms is waiting for CPU |
| base64 → Buffer | 1.7 | 1 | 3 | 16 | |
| write to ffmpeg stdin (backpressure) | 30.8 | 17 | 76 | 240 | x264 can't keep up |
| **frame total** | **172** | 145 | 272 | 526 | 10.8 fps total |
| ffmpeg tail after last frame | 9300 | | | | encoders still ~9 s behind |
| worker startup | 1.1–1.35 s Chrome launch + ~1.0 s scene build (1.6 s under load) | | | | runs in parallel, ~2.5 s once |

CPU during the run: **ffmpeg 364–486 %** (four libx264 `medium` encoders, 4–5 of 8 cores), our Chromes 85–95 %.
Offline, libx264 medium spends 86 CPU-seconds on these 300 frames (0.29 core-s per frame). **The encoder was the
bottleneck**: with encoding switched off, the same capture loop runs at 34 fps (frame 78 ms = 12 renderAt + 65 capture).
That is also why `--workers 3` beat 4 before (18.8 s vs 27.8 s on the slice): fewer x264 processes fighting Chrome for CPU.

## Capture methods (slice, 4 workers, encoder off unless noted)

| method | ms/frame/worker | fps total | wall 10 s slice | wall 60 s (est.) | notes / risks |
|---|---|---|---|---|---|
| 1. `Page.captureScreenshot` JPEG q98 (current) | 78 (capture 65) | 34.1 | 8.8 s | ~55 s | full page: WebGL + DOM captions, overlay canvas, CSS grain/vignette/flash/blur. Deterministic up to ±1 LSB (below) |
| 1 + libx264 medium crf 14 (old default) | 172 | 10.8 | 27.8 s | 101–115 s measured | encoder-bound |
| 1 + libx264 `veryfast` crf 14 | 124 | 24.1 | 12.5 s | | ffmpeg 288 % CPU |
| 1 + libx264 `faster` crf 14 | 135 | 20.9 | 14.4 s | | |
| **1 + h264_videotoolbox (new default)** | 86 | 33.6 | 8.9 s | **43 s measured** | ffmpeg 89 % CPU (mostly JPEG decode); encode is off the critical path |
| 2. `Page.startScreencast` JPEG q98 | 51–59 (capture 29) | 44.7–48.3 | 6.2–6.7 s | | **Not usable.** The frame that arrives after `renderAt` is the previous composited frame: cast frame i+1 is pixel-identical to screenshot frame i (PSNR inf), and cast frame i vs screenshot i has a median of 22.7 dB. Waiting for a second frame removes the gain, and frame delivery depends on compositor timing |
| 3. `gl.readPixels` RGBA + `fetch` POST to node → rawvideo | 845 (readPixels 20, POST 248) | 4.5 | 66.1 s | | posting 8.3 MB from the page is slow. **WebGL canvas only**: no captions, overlay canvas, CSS grain/vignette/flash/whip blur |
| 4. `canvas.toBlob('image/jpeg', .98)` + POST | 66 (toBlob 38, POST 7) | 38.6 | 7.8 s | | 13 % faster than 1, WebGL canvas only (same missing layers as 3) |
| 5. WebCodecs `VideoEncoder` (avc, hardware, 40 Mb/s, annexb) + POST chunks | 70 | 32.7 | 9.2 s | | no faster than 1 + VideoToolbox, and WebGL canvas only |

Methods 3–5 read only the `#gl` canvas. A reel frame is that canvas plus DOM layers composited by Chrome: `#word`
captions (text stroke), the `OV` 2D overlay canvas, `#grain` (mix-blend overlay), `#vig`, `#flash` (multiply),
`#wflash`, `#title`, and the CSS `blur()` on `#gl` during whip pans. Using any of them means redrawing all of that into one
canvas, so text antialiasing and blend modes would change and the frames would differ from today's. None of them
beats screenshot + VideoToolbox by ≥ 20 % anyway (toBlob is +13 % on capture alone). **Decision: keep
`captureScreenshot`.** The remaining per-frame cost is renderAt ~12 ms + GPU ~15 ms + screenshot JPEG encode/transfer
~49 ms. The next lever is the screenshot itself (e.g. `HeadlessExperimental.beginFrame` with chrome-headless-shell),
which was not tried here.

Workers with VideoToolbox (slice): 3 → 10.4 s, **4 → 8.9 s**, 5 → 12.3 s, 6 → 14.1 s. 4 is still the sweet spot (GPU-bound now).

## Encoder quality (300 slice frames, same JPEG input, measured against the captured JPEG frames)

Offline encode time for the 300 frames: libx264 medium 12.0 s real / 86 s CPU; veryfast 4.5 / 27.5; superfast 4.0 / 18.9;
VideoToolbox 3.8 s / 4.1 s CPU at every quality setting (JPEG decode dominates).

| intermediate | size (10 s) | SSIM vs frames | PSNR avg / min | SSIM vs x264 crf 14 | final IG encode (crf 17) from it: size, SSIM vs frames | final vs final-from-frames |
|---|---|---|---|---|---|---|
| libx264 crf 14 medium (old) | 74.7 MB | 0.9841 | 45.95 / 44.16 | 1 | 48.4 MB, 0.9699 | 0.9660 |
| libx264 crf 14 veryfast | 69.9 MB | 0.9827 | 45.52 / 43.80 | 0.9819 | 43.2 MB, 0.9697 | |
| libx264 crf 14 superfast | 96.2 MB | 0.9870 | 46.64 / 44.26 | 0.9810 | 32.7 MB, 0.9664 | |
| VT `-b:v 40M` | 50.7 MB | 0.9752 | 44.72 / 42.74 | 0.9725 | | |
| VT `-b:v 60M` | 75.8 MB | 0.9821 | 46.19 / 43.98 | 0.9767 | | |
| VT `-b:v 80M` | 100.9 MB | 0.9872 | 47.58 / 45.31 | 0.9796 | 30.6 MB, 0.9666 | |
| VT `-q:v 65` | 36.6 MB | 0.9707 | 44.03 / 42.53 | 0.9696 | | |
| VT `-q:v 70` | 66.5 MB | 0.9808 | 45.80 / 44.22 | | | |
| VT `-q:v 72` | 80.8 MB | 0.9843 | 46.63 / 44.93 | | | |
| **VT `-q:v 75` (new default)** | 92.6 MB | **0.9865** | **47.31 / 45.76** | 0.9794 | 30.4 MB, 0.9661 | **0.9734** |
| VT `-q:v 80` | 134.6 MB | 0.9919 | | | 30.2 MB, 0.9671 | 0.9737 |
| VT `-q:v 85` | 179.8 MB | 0.9951 | 51.72 / 50.36 | 0.9833 | 31.6 MB, 0.9682 | 0.9743 |
| HEVC VT `-q:v 60` / `70` | 11.8 / 36.9 MB | 0.9597 / 0.9732 | | | | |
| (frames straight to the final crf 17) | | | | | 36.6 MB, 0.9708 | 1 |

How to read this:
- These frames carry film grain (`grain: {amount: .03}`), so two lossy encodes never match closely. Two libx264 presets
  at the same crf only reach 0.982 SSIM against each other. "SSIM vs x264 crf 14" is therefore capped near 0.98 for any
  encoder. VT q75 scores 0.9794 there, just under 0.98, and q85 scores 0.983. The fair test is against the captured frames:
  q75 beats x264 crf 14 on SSIM (0.9865 vs 0.9841) and on PSNR (mean +1.4 dB, minimum +1.6 dB).
- The final IG file built from a VT q75 intermediate is closer to a final encoded straight from the frames (0.9734)
  than the old path's final is (0.9660).
- The trade-off is grain. In 2x crops, VT q75 slightly softens the per-pixel grain. q85 keeps it, but at about twice
  the size. The final crf 17 encode then spends fewer bits: the foodcoma final was 165 MB on the VT path against 273 MB
  on the old one (SSIM 0.966 between the two finals, the same floor as above). `--vq 85` keeps more grain, and `--x264`
  restores the old encoder exactly.
- The final IG encode (`mix_ig.sh`, libx264 crf 17) and the phone preview stay on libx264. A VT final at the same bitrate
  was not shown to be equal, so they are unchanged.

## Determinism

`det_test.mjs` on 5 foodcoma frames: the WebGL canvas is identical across histories and browsers. The composited page
screenshot from a second Chrome instance differs by ±1 level in 32–64 pixels (PSNR 96–99 dB). Chrome's compositor
does this, and it was already true for the old worker split. A full render (4 equal worker ranges) against a per-shot
render: 1633/1809 captured JPEGs are byte-identical, and the other 176 differ only by this ±1-LSB noise, never at cut
boundaries in particular. Spliced cache output: every frame outside the re-rendered shots decodes bit-identical to the
cold render, including the frames on both sides of each re-rendered shot's cuts. Overall PSNR is 57 dB.

## Results (foodcoma, 60.3 s, full quality)

| | before | after |
|---|---|---|
| render, full | 101 s (`--workers 3`, make_reel2 default), 115 s (`--workers 4`) | **43 s** (VT, 4 workers, no cache) |
| render, cold cache | | 45 s |
| render, warm cache (nothing changed) | 101 s | **1 s** (stream-copy concat) |
| render, 4 shots changed (grandma plate5 horn round, 309 frames) | 101 s | **12.6 s** |
| render, 1 shot changed (pie, 103 frames) | 101 s | 7 s |
| draft render (`--draft`, 905 frames, cold) | | 19 s |
| review sheet stills (23 PNGs) | 10.2 s | 3.3 s (2 Chromes, fast PNG zlib, same pixels) |
| make_reel2 end-to-end, warm cache | ~200 s (101 s render + ~100 s other steps) | 99–102 s (render 1–7 s; IG mix ~54 s and preview ~29 s are now the bulk) |
| intermediate `<name>_render.mp4` | 426 MB | 522 MB (+ the same again in `.render_cache/`) |

Disk: the cache keeps one segment per shot, about the same size as `<name>_render.mp4` (~500 MB for 60 s). Delete
`reels/<name>/.render_cache/` when a reel ships. Stale segments are pruned on every cached render.

## Delivery encodes (measured 2026-11-26, foodcoma 60.3 s, from the same 426 MB VT render)

Before, after the render `make_reel2.sh` re-encoded the video in `mix_ig.sh` (libx264 crf 17 medium, then the music pass copied
the 426 MB video again) and then built the preview from the final with libx264 crf 27 `-preset slow`, retrying up to 4 CRFs.

| step | before | after |
|---|---|---|
| mix (voice + sfx + music, mastered) | 80.2 s (incl. the video encode) | **12.9 s**: `AUDIO_ONLY=1 mix_ig.sh` → `.m4a`, audio byte-identical |
| final + preview | 35.8 s preview (+ the encode above) | **~25 s** both: `encode_final.sh`, two parallel ffmpeg runs, `-hwaccel videotoolbox` decode |
| steps 6–7 total | 116.0 s | **37.7 s** |

Quality (SSIM vs the render, first 20 s): final 0.980 (crf 17 medium) → **0.983** (crf 16 veryfast; 319 MB vs 272 MB);
preview 0.949 (x264 crf 27 slow, 18 MB) → **0.953** (VideoToolbox ~3 Mb/s from the duration, 26 MB, first try under 30 MB).
Same frame count and duration; the audio stream is identical. What didn't help: one ffmpeg with `split` to both encoders, or
two parallel processes with CPU decoding (46.6 s each): decoding the ~55 Mb/s render on the CPU was the bottleneck.
check.py now runs after the encode (15.5 s) instead of beside the old preview.
