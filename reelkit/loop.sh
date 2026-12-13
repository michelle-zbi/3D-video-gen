#!/bin/zsh
# Control the daily reel loop (reelkit/docs/DAILY.md). The loop measures, learns, writes a script and builds on its
# own; it stops twice per reel for the owner: once on the script, once on the finished video before it is posted.
#   loop.sh status                      schedule, what is waiting for the owner, last runs
#   loop.sh log                         follow the newest run log
#   loop.sh run [steps]                 start a run now (steps: comma list, default measure,learn,script,build,critic)
#   loop.sh stop                        kill a run that is in progress
#   loop.sh pause | resume              no runs until resume (creates / removes .loop_off)
#   loop.sh approve script <name>       owner only: the script is good, build it on the next run
#   loop.sh reject  script <name> "why" owner only: rewrite it on the next run using this feedback
#   loop.sh approve post <name>         owner only: post this exact video and caption to Instagram (and YouTube, if set up) now
#   loop.sh reject  post <name> "why"   owner only: fix the video on the next run using this feedback
#   loop.sh drop <name>                 take a reel out of the loop
#   loop.sh set <name> <stage> [video]  used by the run itself: script-waiting | built-waiting
#   loop.sh install | uninstall         add / remove the daily launchd job (macOS; on Linux call daily_run.sh from cron)
# State is one line per reel in library/queue.txt (local, gitignored): name<TAB>stage<TAB>date<TAB>video<TAB>note
SELF="reelkit/loop.sh"; R="${0:A:h:h}"; L="com.reelkit.reel-loop"; P="$HOME/Library/LaunchAgents/$L.plist"; D="gui/$(id -u)"
Q="$R/library/queue.txt"; mkdir -p "$R/logs" "$R/library"; touch "$Q"
HOUR="${LOOP_HOUR:-10}"; MIN="${LOOP_MINUTE:-43}"

stage_of(){ awk -F'\t' -v n="$1" '$1==n{print $2}' "$Q"; }
field(){ awk -F'\t' -v n="$1" -v k="$2" '$1==n{print $k}' "$Q"; }
put(){ # name stage [video] [note]: replace or add the reel's line
  local v="${3:-$(field "$1" 4)}" tmp="$Q.tmp"
  awk -F'\t' -v n="$1" '$1!=n' "$Q" > "$tmp"
  printf '%s\t%s\t%s\t%s\t%s\n' "$1" "$2" "$(date +%F)" "$v" "${4:-}" >> "$tmp"; mv "$tmp" "$Q"
}
owner_only(){ # approvals come from a person at a terminal, or from an agent quoting the owner's own words
  if [[ -n "$REEL_LOOP_HEADLESS" ]]; then echo "refused: the unattended run cannot approve or reject. This is the owner's step." >&2; exit 3; fi
  if [[ ! -t 0 && -z "$OWNER_SAID" ]]; then
    echo "refused: no terminal. An agent acting for the owner passes their words: OWNER_SAID='<what they wrote>' $SELF $*" >&2; exit 3; fi
  [[ -n "$OWNER_SAID" ]] && echo "$(date '+%F %T') $* :: owner said: $OWNER_SAID" >> "$R/logs/approvals.txt"
  echo "$(date '+%F %T') $*" >> "$R/logs/status.txt"
}
need(){ [[ -n "$1" ]] || { echo "usage: see the top of $0" >&2; exit 2; }; }
waiting(){
  awk -F'\t' -v r="$R" '
    $2=="script-waiting"{print "WAITING FOR YOU: script \"" $1 "\"\n  read:    reels/" $1 "/lines.txt and reels/" $1 "/script_notes.md\n  then:    reelkit/loop.sh approve script " $1 "    or    reelkit/loop.sh reject script " $1 " \"why\""}
    $2=="built-waiting"{print "WAITING FOR YOU: video \"" $1 "\"\n  watch:   " $4 "\n  caption: reels/" $1 "/caption.txt   critic: reels/" $1 "/critic/critic.md\n  then:    reelkit/loop.sh approve post " $1 "    or    reelkit/loop.sh reject post " $1 " \"why\""}
    $2=="script-approved"{print "next run builds: " $1}
    $2=="script-rejected"{print "next run rewrites the script: " $1}
    $2=="post-rejected"{print "next run fixes the video: " $1}' "$Q"
}

case "${1:-status}" in
  status)
    if launchctl print "$D/$L" >/dev/null 2>&1; then echo "scheduled: yes, daily at $(printf '%02d:%02d' $HOUR $MIN) (launchd $L)"; else echo "scheduled: no (reelkit/loop.sh install)"; fi
    [[ -e "$R/.loop_off" ]] && echo "PAUSED (.loop_off): reelkit/loop.sh resume to restart"
    if [[ -d "$R/.loop_running" ]]; then echo "running now: yes (pid $(cat "$R/logs/run.pid" 2>/dev/null)); reelkit/loop.sh log to watch"; else echo "running now: no"; fi
    w=$(waiting); echo "${w:-nothing is waiting for you}"
    echo "--- reels in the loop"; [[ -s "$Q" ]] && cut -f1-3 "$Q" | tail -8 || echo "(none)"
    echo "--- last runs"; tail -6 "$R/logs/status.txt" 2>/dev/null || echo "(none yet)";;
  waiting) waiting;;
  log)  f=$(ls -t "$R"/logs/daily-*.log 2>/dev/null | head -1); [[ -n "$f" ]] && tail -n 40 -f "$f" || echo "no logs yet";;
  run)
    if launchctl print "$D/$L" >/dev/null 2>&1 && [[ -z "$2" ]]; then launchctl kickstart "$D/$L" && echo "started; reelkit/loop.sh log to watch"
    else STEPS="${2:-}" nohup "$R/reelkit/daily_run.sh" >/dev/null 2>&1 & echo "started (pid $!); reelkit/loop.sh log to watch"; fi;;
  stop) pid=$(cat "$R/logs/run.pid" 2>/dev/null); [[ -n "$pid" ]] && { pkill -TERM -P "$pid"; kill "$pid" 2>/dev/null; }; rmdir "$R/.loop_running" 2>/dev/null; echo "stopped";;
  pause) touch "$R/.loop_off"; echo "paused";;
  resume) rm -f "$R/.loop_off"; echo "resumed";;
  set)
    need "$3"; case "$3" in script-waiting|built-waiting) ;; *) echo "set takes script-waiting or built-waiting; other stages belong to the owner" >&2; exit 2;; esac
    [[ -f "$R/reels/$2/lines.txt" ]] || { echo "no reels/$2/lines.txt" >&2; exit 2; }
    if [[ "$3" == built-waiting ]]; then
      [[ "$(stage_of "$2")" == (script-approved|post-rejected|built-waiting) ]] || { echo "refused: the owner has not approved the script of $2 (stage: $(stage_of "$2"))" >&2; exit 3; }
      [[ -f "$4" && -f "$R/reels/$2/caption.txt" ]] || { echo "built-waiting needs the video path and reels/$2/caption.txt" >&2; exit 2; }
    fi
    put "$2" "$3" "${4:-}"; echo "$2 -> $3"
    osascript -e "display notification \"$2: ${3/-waiting/} is ready for you. reelkit/loop.sh status\" with title \"Reel loop\"" 2>/dev/null;;
  approve|reject)
    need "$3"; what="$2"; n="$3"; st=$(stage_of "$n")
    [[ "$what" == script && "$st" != script-waiting ]] && { echo "$n is not waiting on its script (stage: ${st:-not in the loop})" >&2; exit 2; }
    [[ "$what" == post && "$st" != built-waiting ]] && { echo "$n is not waiting on its video (stage: ${st:-not in the loop})" >&2; exit 2; }
    [[ "$what" == (script|post) ]] || { echo "approve/reject takes: script or post" >&2; exit 2; }
    owner_only "$@"
    if [[ "$1" == reject ]]; then
      need "$4"; printf '%s  (%s, %s)\n' "$4" "$what" "$(date +%F)" >> "$R/reels/$n/feedback.txt"
      put "$n" "$what-rejected" "" "$4"; [[ "$what" == post ]] && put "$n" post-rejected "$(field "$n" 4)" "$4"
      echo "$n: feedback saved to reels/$n/feedback.txt; the next run acts on it (reelkit/loop.sh run to start now)"
    elif [[ "$what" == script ]]; then
      put "$n" script-approved; echo "$n: script approved; the next run builds it (reelkit/loop.sh run to start now)"
    else
      v=$(field "$n" 4); cap="$R/reels/$n/caption.txt"
      echo "posting $v with reels/$n/caption.txt ..."
      if "$R/.venv/bin/python3" "$R/reelkit/insights/ig_post.py" "$v" --caption-file "$cap" --yes | tee -a "$R/logs/post-$n.log"; then
        put "$n" posted "$v" "$(grep -o 'https://www.instagram.com/[^ ]*' "$R/logs/post-$n.log" | tail -1)"
        echo "$n: posted. The next runs record it and write its postmortem at 24 h and 72 h."
        if [[ -f "$R/.youtube/request.token" ]]; then  # YouTube Shorts too, once the owner has signed in (docs/youtube-setup.md)
          echo "posting the same video to YouTube Shorts ..."
          "$R/.venv/bin/python3" "$R/reelkit/insights/yt_post.py" "$v" --caption-file "$cap" --reel "$n" --yes < /dev/null | tee -a "$R/logs/post-$n.log" \
            || echo "$n: the YouTube upload failed (Instagram is posted). Check YouTube Studio before retrying by hand." >&2
        fi
      else
        echo "$n: the upload reported a failure. Check the account before retrying: a failed upload can still publish." >&2; exit 1
      fi
    fi;;
  drop) need "$2"; put "$2" dropped; echo "$2 dropped";;
  install)
    mkdir -p "$HOME/Library/LaunchAgents"
    cat > "$P" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$L</string>
  <key>ProgramArguments</key><array><string>/bin/zsh</string><string>$R/reelkit/daily_run.sh</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>$HOUR</integer><key>Minute</key><integer>$MIN</integer></dict>
  <key>StandardOutPath</key><string>$R/logs/launchd.out</string>
  <key>StandardErrorPath</key><string>$R/logs/launchd.err</string>
  <key>WorkingDirectory</key><string>$R</string>
</dict></plist>
PL
    launchctl bootout "$D/$L" 2>/dev/null; launchctl bootstrap "$D" "$P" && echo "installed: daily at $(printf '%02d:%02d' $HOUR $MIN)";;
  uninstall) launchctl bootout "$D/$L" 2>/dev/null; rm -f "$P"; echo "removed";;
  *) sed -n 2,16p "$0";;
esac
