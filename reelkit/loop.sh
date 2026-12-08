#!/bin/zsh
# Control the autonomous reel loop.
#   loop.sh status     schedule, whether it's running now, last runs
#   loop.sh log        follow today's run log (Ctrl-C to stop watching; the run keeps going)
#   loop.sh run        start a run now
#   loop.sh stop       kill a run that's in progress
#   loop.sh pause      no more runs until resume        (creates .loop_off)
#   loop.sh noposting  keep measuring + building, don't post (creates .autopost_off)
#   loop.sh resume     undo pause and noposting
#   loop.sh install    (re)install the daily launchd job
#   loop.sh uninstall  remove the launchd job completely
R="$HOME/roblox-reel"; L="com.anima3js.reel-loop"; P="$HOME/Library/LaunchAgents/$L.plist"; D="gui/$(id -u)"
case "${1:-status}" in
  status)
    if launchctl print "$D/$L" >/dev/null 2>&1; then echo "scheduled: yes, daily at 10:43 (launchd $L)"; else echo "scheduled: NO (run: loop.sh install)"; fi
    [[ -e "$R/.loop_off" ]] && echo "PAUSED (.loop_off) — loop.sh resume to restart"
    [[ -e "$R/.autopost_off" ]] && echo "POSTING OFF (.autopost_off)"
    if [[ -d "$R/.loop_running" ]]; then echo "running now: yes (pid $(cat $R/logs/run.pid 2>/dev/null)) — loop.sh log to watch"; else echo "running now: no"; fi
    echo "--- last runs"; tail -6 "$R/logs/status.txt" 2>/dev/null || echo "(none yet)";;
  log)  f=$(ls -t "$R"/logs/daily-*.log 2>/dev/null | head -1); [[ -n "$f" ]] && tail -n 40 -f "$f" || echo "no logs yet";;
  run)  launchctl kickstart "$D/$L" && echo "started; loop.sh log to watch";;
  stop) pid=$(cat "$R/logs/run.pid" 2>/dev/null); [[ -n "$pid" ]] && pkill -TERM -P "$pid"; kill "$pid" 2>/dev/null; rmdir "$R/.loop_running" 2>/dev/null; echo "stopped";;
  pause) touch "$R/.loop_off"; echo "paused";;
  noposting) touch "$R/.autopost_off"; echo "posting off";;
  resume) rm -f "$R/.loop_off" "$R/.autopost_off"; echo "resumed";;
  install)
    mkdir -p "$HOME/Library/LaunchAgents" "$R/logs"
    cat > "$P" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$L</string>
  <key>ProgramArguments</key><array><string>/bin/zsh</string><string>$R/reelkit/daily_run.sh</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>10</integer><key>Minute</key><integer>43</integer></dict>
  <key>StandardOutPath</key><string>$R/logs/launchd.out</string>
  <key>StandardErrorPath</key><string>$R/logs/launchd.err</string>
  <key>WorkingDirectory</key><string>$R</string>
</dict></plist>
PL
    launchctl bootout "$D/$L" 2>/dev/null; launchctl bootstrap "$D" "$P" && echo "installed: daily at 10:43";;
  uninstall) launchctl bootout "$D/$L" 2>/dev/null; rm -f "$P"; echo "removed";;
  *) sed -n 2,12p "$0";;
esac
