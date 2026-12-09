# Reference library

Reference reels you collect, measured with `reelkit/insights/analyze_ref.py` and broken down by hand.
New scripts should start from one of the formats in [FORMATS.md](FORMATS.md).

**Add a new one:** `reelkit/insights/add_ref.sh <instagram_url>` downloads it to `ref/ref<N>.mp4`, writes `library/refs/ref<N>/`,
and appends a stub below.

`library/refs/` is gitignored in this public copy: reference reels belong to their creators, so keep their
transcripts and frames local.
