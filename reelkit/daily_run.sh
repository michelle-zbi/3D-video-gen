#!/bin/zsh
# Runs the autonomous reel routine (reelkit/docs/DAILY.md) in a headless Claude session. Started by launchd
# (~/Library/LaunchAgents/com.anima3js.reel-loop.plist) every day; control it with reelkit/loop.sh.
#   daily_run.sh          full routine
#   daily_run.sh --test   just checks Claude starts and can read the repo (no build, no post)
R="$HOME/roblox-reel"; cd "$R" || exit 1
# the repo venv first: python3 must have numpy (sounds.py, check.py, sfx library) and mlx_whisper
export PATH="$R/.venv/bin:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
day=$(date +%F); log="$R/logs/daily-$day.log"; statf="$R/logs/status.txt"
note(){ osascript -e "display notification \"$1\" with title \"Reel loop\"" 2>/dev/null; }
if [[ -e "$R/.loop_off" ]]; then echo "$(date '+%F %T') skipped: .loop_off present" >> "$statf"; exit 0; fi
# a .loop_running left by a killed run (its pid in logs/run.pid is gone) would block every later day: clear it
if [[ -d "$R/.loop_running" ]]; then op=$(cat "$R/logs/run.pid" 2>/dev/null)
  if [[ -z "$op" ]] || ! kill -0 "$op" 2>/dev/null; then echo "$(date '+%F %T') cleared stale .loop_running (pid ${op:-none} gone)" >> "$statf"; rmdir "$R/.loop_running" 2>/dev/null; fi; fi
if ! mkdir "$R/.loop_running" 2>/dev/null; then echo "$(date '+%F %T') skipped: already running" >> "$statf"; exit 0; fi
trap 'rmdir "$R/.loop_running" 2>/dev/null' EXIT
echo $$ > "$R/logs/run.pid"
if [[ "$1" == "--test" ]]; then
  prompt='Reply with one line: the first line of ~/roblox-reel/reelkit/docs/DAILY.md. Do nothing else.'; name="reel-loop-test"
else
  prompt="Daily autonomous reel run for $day. The owner authorized posting with no human in the loop (memory: reel-autopost). Follow ~/roblox-reel/reelkit/docs/DAILY.md step by step; aim to have the reel posted by about 12:00 local. Skip posting if ~/roblox-reel/.autopost_off exists. End with a 3-line summary: what you posted (link) or why you skipped, what it tests, anything that broke."
  name="reel-loop $day"
fi
echo "$(date '+%F %T') started ($name) pid $$" >> "$statf"; note "Started: $name"
# caffeinate keeps the Mac awake for the whole run (renders take ~1 h)
caffeinate -i claude -p "$prompt" --permission-mode auto --name "$name" >> "$log" 2>&1
rc=$?
summary=$(tail -3 "$log" | tr '\n' ' ' | cut -c1-180)
echo "$(date '+%F %T') finished rc=$rc :: $summary" >> "$statf"
note "Finished (rc=$rc): ${summary:0:90}"
rm -f "$R/logs/run.pid"
