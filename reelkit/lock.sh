#!/usr/bin/env bash
# The shared headless-Chrome lock: one Chrome job at a time (parallel GPU work hangs renders). Lock = the directory
# <repo>/.chrome_lock holding the owner's pid, so a lock left behind by a killed job is detected and cleared.
#   reelkit/lock.sh <cmd> [args...]          run one command under the lock (released on exit, Ctrl+C or failure)
#   source reelkit/lock.sh; lock_acquire ... lock_release        inside bash scripts (make_reel2.sh, set_preview.sh)
# Stale: a lock whose pid is no longer running is removed at once; a pid-less lock (made by an old
# `until mkdir .chrome_lock` one-liner) is removed once it is older than LOCK_STALE_MIN minutes (default 45).
# Python callers: reelkit/hook_variants.py ChromeLock follows the same rules.
# Time cap: LOCK_MAX_MIN=N (daily_run.sh sets 60) kills a job still holding the lock after N minutes (TERM, then KILL),
# releases the lock, exits 124 and logs it to logs/status.txt, so one hung render cannot hold the machine and the day.
# Unset or 0: no cap (interactive use). `lock_run <cmd>` applies it inside scripts (make_reel2.sh).
LOCK_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOCK_DIR="${LOCK_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.chrome_lock}"
LOCK_HELD=""

lock_acquire() {
  local waited=0 pid
  until mkdir "$LOCK_DIR" 2>/dev/null; do
    pid=$(cat "$LOCK_DIR/pid" 2>/dev/null || true)
    if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then
      echo "lock: clearing stale $LOCK_DIR (pid $pid is gone)" >&2; rm -f "$LOCK_DIR/pid"; rmdir "$LOCK_DIR" 2>/dev/null; continue
    fi
    if [ -z "$pid" ] && [ -n "$(find "$LOCK_DIR" -maxdepth 0 -mmin +"${LOCK_STALE_MIN:-45}" 2>/dev/null)" ]; then
      echo "lock: clearing pid-less $LOCK_DIR older than ${LOCK_STALE_MIN:-45} min" >&2; rmdir "$LOCK_DIR" 2>/dev/null; continue
    fi
    if [ $((waited % 60)) -eq 0 ]; then echo "lock: waiting for $LOCK_DIR (held by pid ${pid:-unknown}: $(cat "$LOCK_DIR/cmd" 2>/dev/null || echo 'another Chrome job'))" >&2; fi
    sleep 2; waited=$((waited + 2))
  done
  echo $$ > "$LOCK_DIR/pid"; LOCK_HELD=1
}

lock_release() {
  if [ -n "$LOCK_HELD" ]; then rm -f "$LOCK_DIR/pid" "$LOCK_DIR/cmd"; rmdir "$LOCK_DIR" 2>/dev/null; LOCK_HELD=""; fi
}

lock_kill_tree() {  # pid [signal]: children first, so Chrome and ffmpeg under a node or bash job go too
  local c; for c in $(pgrep -P "$1" 2>/dev/null); do lock_kill_tree "$c" "${2:-TERM}"; done
  kill -"${2:-TERM}" "$1" 2>/dev/null
}

# Run one command holding the lock. With LOCK_MAX_MIN > 0 the command runs under a watchdog (see the header).
lock_run() {
  local rc=0 max="${LOCK_MAX_MIN:-0}"
  lock_acquire
  echo "$(date '+%F %T') $*" | cut -c1-200 > "$LOCK_DIR/cmd"
  if [ "$max" -gt 0 ] 2>/dev/null; then
    local flag; flag=$(mktemp "${TMPDIR:-/tmp}/lockcap.XXXXXX"); rm -f "$flag"
    "$@" & local job=$!
    trap 'lock_kill_tree '"$job"'; lock_release; exit 130' INT TERM
    ( sleep $((max * 60)); kill -0 "$job" 2>/dev/null || exit 0
      : > "$flag"; lock_kill_tree "$job" TERM; sleep 20; lock_kill_tree "$job" KILL ) &
    local dog=$!
    wait "$job" || rc=$?
    lock_kill_tree "$dog"; wait "$dog" 2>/dev/null || true   # 143 here would stop a set -e caller
    trap - INT TERM
    if [ -e "$flag" ]; then
      rm -f "$flag"; rc=124
      echo "lock: killed after ${max} min (LOCK_MAX_MIN): $*" >&2
      mkdir -p "$LOCK_ROOT/logs"
      echo "$(date '+%F %T') chrome job killed after ${max} min (LOCK_MAX_MIN), lock released: $*" | cut -c1-300 >> "$LOCK_ROOT/logs/status.txt"
    fi
  else
    "$@" || rc=$?
  fi
  lock_release
  return $rc
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -euo pipefail
  [ $# -gt 0 ] || { echo "usage: reelkit/lock.sh <cmd> [args...]" >&2; exit 1; }
  trap lock_release EXIT; trap 'lock_release; exit 130' INT TERM
  rc=0; lock_run "$@" || rc=$?; exit $rc
fi
