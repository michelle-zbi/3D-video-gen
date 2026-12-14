#!/bin/zsh
# One run of the daily reel loop (reelkit/docs/DAILY.md) in a headless Claude session. Started by launchd every day
# (reelkit/loop.sh install) or by hand (reelkit/loop.sh run). It never posts and never approves: those are the owner's.
#   daily_run.sh                       full run
#   STEPS=measure,learn daily_run.sh   only these steps (measure,learn,script,build,critic); fewer steps, fewer tokens
#   daily_run.sh --test                checks that Claude starts and can read the repo (no build)
# Every run appends its tokens, cost and time to logs/loop_runs.jsonl.
R="${0:A:h:h}"; cd "$R" || exit 1
export PATH="$R/.venv/bin:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export REEL_LOOP_HEADLESS=1                      # loop.sh refuses approve/reject while this is set
export CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=7200000  # wait up to 2 h for background renders (default ends the run after 10 min)
export LOCK_MAX_MIN="${LOCK_MAX_MIN:-60}"         # reelkit/lock.sh kills a Chrome job still holding the lock after 60 min
RUN_MAX_MIN="${RUN_MAX_MIN:-240}"                 # the whole run is stopped after 4 h (logged to status.txt)
STEPS="${STEPS:-measure,learn,script,build,critic}"
mkdir -p "$R/logs"; stamp=$(date +%F-%H%M); day=$(date +%F)
log="$R/logs/daily-$stamp.log"; raw="$R/logs/daily-$stamp.json"; statf="$R/logs/status.txt"
note(){ osascript -e "display notification \"$1\" with title \"Reel loop\"" 2>/dev/null; }
command -v claude >/dev/null || { echo "$(date '+%F %T') skipped: no claude CLI on PATH" >> "$statf"; exit 1; }
if [[ -e "$R/.loop_off" ]]; then echo "$(date '+%F %T') skipped: paused (.loop_off)" >> "$statf"; exit 0; fi
# a .loop_running left by a killed run (its pid is gone) would block every later day: clear it
if [[ -d "$R/.loop_running" ]]; then op=$(cat "$R/logs/run.pid" 2>/dev/null)
  if [[ -z "$op" ]] || ! kill -0 "$op" 2>/dev/null; then echo "$(date '+%F %T') cleared stale .loop_running" >> "$statf"; rmdir "$R/.loop_running" 2>/dev/null; fi; fi
if ! mkdir "$R/.loop_running" 2>/dev/null; then echo "$(date '+%F %T') skipped: already running" >> "$statf"; exit 0; fi
trap 'rmdir "$R/.loop_running" 2>/dev/null; rm -f "$R/logs/run.pid"' EXIT
echo $$ > "$R/logs/run.pid"
if [[ "$1" == "--test" ]]; then
  prompt='Reply with one line: the first line of reelkit/docs/DAILY.md in this repo. Do nothing else.'; name="reel-loop-test"; STEPS=test
else
  name="reel-loop $day"
  prompt="Daily reel loop run for $day in $R. Follow reelkit/docs/DAILY.md from the top. Steps enabled for this run: $STEPS (skip every step not in that list). Nobody is at the keyboard: do not ask questions, and stop at the first owner stop you reach. You may not post, approve or reject; reelkit/loop.sh will refuse. End with the run summary DAILY.md asks for."
fi
echo "$(date '+%F %T') started ($name; steps: $STEPS) pid $$" >> "$statf"; note "Started: $name"
t0=$(date +%s)
caffeinate -i claude -p "$prompt" --permission-mode auto --name "$name" --output-format json < /dev/null > "$raw" 2>> "$log" &
job=$!
( sleep $(( RUN_MAX_MIN * 60 )); kill -0 $job 2>/dev/null || exit 0
  echo "$(date '+%F %T') stopped: run went past RUN_MAX_MIN=$RUN_MAX_MIN min" >> "$statf"
  pkill -TERM -P $job; kill -TERM $job ) &
dog=$!
wait $job; rc=$?
kill $dog 2>/dev/null; pkill -P $dog 2>/dev/null
# the reply goes to the readable log; tokens, cost and time go to logs/loop_runs.jsonl
python3 - "$raw" "$log" "$R/logs/loop_runs.jsonl" "$STEPS" "$(( $(date +%s) - t0 ))" "$rc" <<'PY'
import json, sys, datetime
raw, log, runs, steps, secs, rc = sys.argv[1:7]
try:
    d = json.load(open(raw))
except Exception:
    d = {}
u = d.get('usage') or {}
row = {'at': datetime.datetime.now().isoformat(timespec='seconds'), 'steps': steps, 'seconds': int(secs), 'rc': int(rc),
       'turns': d.get('num_turns'), 'input_tokens': u.get('input_tokens'), 'output_tokens': u.get('output_tokens'),
       'cache_read_tokens': u.get('cache_read_input_tokens'), 'cache_write_tokens': u.get('cache_creation_input_tokens'),
       'cost_usd': d.get('total_cost_usd')}
open(runs, 'a').write(json.dumps(row) + '\n')
open(log, 'a').write((d.get('result') or '(no reply; see ' + raw + ')') + '\n')
print(f"{row['seconds']} s, {row['output_tokens']} output tokens, ${row['cost_usd']}")
PY
summary=$(tail -3 "$log" | tr '\n' ' ' | cut -c1-180)
echo "$(date '+%F %T') finished rc=$rc ($(tail -1 "$R/logs/loop_runs.jsonl" | python3 -c 'import json,sys; r=json.loads(sys.stdin.read()); print(r["seconds"], "s,", r["output_tokens"], "output tokens, $", r["cost_usd"])' 2>/dev/null)) :: $summary" >> "$statf"
w=$("$R/reelkit/loop.sh" waiting | head -1)
note "${w:-Finished (rc=$rc): ${summary:0:90}}"
