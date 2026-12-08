#!/usr/bin/env bash
# The shared headless-Chrome lock: one Chrome job at a time (parallel GPU work hangs renders). Lock = the directory
# <repo>/.chrome_lock holding the owner's pid, so a lock left behind by a killed job is detected and cleared.
#   reelkit/lock.sh <cmd> [args...]          run one command under the lock (released on exit, Ctrl+C or failure)
#   source reelkit/lock.sh; lock_acquire ... lock_release        inside bash scripts (make_reel2.sh, set_preview.sh)
# Stale: a lock whose pid is no longer running is removed at once; a pid-less lock (made by an old
# `until mkdir .chrome_lock` one-liner) is removed once it is older than LOCK_STALE_MIN minutes (default 45).
# Python callers: reelkit/hook_variants.py ChromeLock follows the same rules.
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
    if [ $((waited % 60)) -eq 0 ]; then echo "lock: waiting for $LOCK_DIR (held by pid ${pid:-unknown}; another Chrome job is running)" >&2; fi
    sleep 2; waited=$((waited + 2))
  done
  echo $$ > "$LOCK_DIR/pid"; LOCK_HELD=1
}

lock_release() {
  if [ -n "$LOCK_HELD" ]; then rm -f "$LOCK_DIR/pid"; rmdir "$LOCK_DIR" 2>/dev/null; LOCK_HELD=""; fi
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -euo pipefail
  [ $# -gt 0 ] || { echo "usage: reelkit/lock.sh <cmd> [args...]" >&2; exit 1; }
  lock_acquire; trap lock_release EXIT; trap 'lock_release; exit 130' INT TERM
  "$@"
fi
