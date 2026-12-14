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
#                                       ig_post.py refuses inside 6 h of the last post, after 2 today, or a file it posted before: FORCE=1 to override
#   loop.sh retry yt <name>             owner only: post a reel that is on Instagram but not yet on YouTube
#   loop.sh reject  post <name> "why"   owner only: fix the video on the next run using this feedback
#   loop.sh drop <name>                 take a reel out of the loop
#   loop.sh set <name> <stage> [video]  used by the run itself: script-waiting | built-waiting
#   loop.sh mirror                      copy the queue to its GitHub issue now (it also happens after every change)
#   loop.sh install | uninstall         add / remove the daily launchd job (macOS; on Linux call daily_run.sh from cron)
# State is one line per reel in library/queue.txt (local, gitignored): name<TAB>stage<TAB>date<TAB>video<TAB>note
# A posted reel's note is "<instagram permalink> yt=ok|failed|off" (off: no YouTube sign-in at the time).
SELF="reelkit/loop.sh"; R="${0:A:h:h}"; L="com.reelkit.reel-loop"; P="$HOME/Library/LaunchAgents/$L.plist"; D="gui/$(id -u)"
Q="$R/library/queue.txt"; mkdir -p "$R/logs" "$R/library"; touch "$Q"
HOUR="${LOOP_HOUR:-10}"; MIN="${LOOP_MINUTE:-43}"

stage_of(){ awk -F'\t' -v n="$1" '$1==n{print $2}' "$Q"; }
field(){ awk -F'\t' -v n="$1" -v k="$2" '$1==n{print $k}' "$Q"; }
qlock(){ # one writer at a time: a run and an owner command at the same moment would otherwise drop a line
  local i=0; until mkdir "$Q.lock" 2>/dev/null; do
    (( ++i > 150 )) && { echo "queue.txt is locked ($Q.lock); remove it if no loop.sh is running" >&2; exit 1; }; sleep 0.2; done
}
put(){ # name stage [video] [note]: replace or add the reel's line
  qlock
  local v="${3:-$(field "$1" 4)}" tmp="$Q.tmp.$$"
  awk -F'\t' -v n="$1" '$1!=n' "$Q" > "$tmp"
  printf '%s\t%s\t%s\t%s\t%s\n' "$1" "$2" "$(date +%F)" "$v" "${4:-}" >> "$tmp"; mv "$tmp" "$Q"
  rmdir "$Q.lock"
  mirror
}
# The queue, minus local paths and feedback text, is copied into one GitHub issue's body after every change so phone and
# cloud sessions can read it (the repo is public: reel names, stages, dates and public post links only). The issue number
# lives in library/queue_issue (made on first use). In the background; failures go to logs/queue_mirror.log.
# LOOP_MIRROR=0 turns it off.
mirror(){ [[ "${LOOP_MIRROR:-1}" == 0 ]] || ( sync_issue >> "$R/logs/queue_mirror.log" 2>&1 ) &! }
sync_issue(){
  local gh=$(command -v gh || echo /opt/homebrew/bin/gh) f="$R/library/queue_issue" body num i=0
  until mkdir "$R/library/.mirror.lock" 2>/dev/null; do (( ++i > 300 )) && return 1; sleep 0.2; done
  trap 'rmdir "$R/library/.mirror.lock" 2>/dev/null' EXIT
  cd "$R" || return 1
  body=$(awk -F'\t' -v now="$(date '+%F %H:%M')" 'BEGIN{print "Mirror of `library/queue.txt`, rewritten by `reelkit/loop.sh` after every stage change. Read-only here: the laptop is the source.\n\nUpdated " now ".\n\n| reel | stage | since | posted |\n|---|---|---|---|"}
    {ig=""; yt=""; if (match($5, /https:\/\/www\.instagram\.com\/[^ ]*/)) ig=substr($5, RSTART, RLENGTH); if (match($5, /yt=[a-z]+/)) yt=substr($5, RSTART+3, RLENGTH-3)
     post=(ig != "" ? "[Instagram](" ig ")" : ""); if (yt != "") post=post " · YouTube: " yt
     print "| " $1 " | " $2 " | " $3 " | " post " |"; n++}
    END{if (!n) print "| (empty) | | | |"}' "$Q")
  num=$(cat "$f" 2>/dev/null)
  if [[ -z "$num" ]]; then
    num=$("$gh" issue create --title "Reel loop queue (mirror of library/queue.txt)" --body "$body" | grep -o '[0-9]*$') || return 1
    echo "$num" > "$f"; echo "$(date '+%F %T') created issue #$num"
  else
    "$gh" issue edit "$num" --body "$body" >/dev/null && echo "$(date '+%F %T') synced #$num"
  fi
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
    $2=="post-rejected"{print "next run fixes the video: " $1}
    $2=="posted" && $5 ~ /yt=(failed|off|pending)/{print "NOT ON YOUTUBE YET: \"" $1 "\" (" ($5 ~ /yt=off/ ? "no YouTube sign-in when it was posted" : $5 ~ /yt=pending/ ? "the YouTube step never finished" : "the YouTube upload failed") ")\n  then:    reelkit/loop.sh retry yt " $1}' "$Q"
}
yt_post(){ # name video caption -> ok | failed | off ; prints the upload's output and appends it to logs/post-<name>.log
  [[ -f "$R/.youtube/request.token" ]] || { echo off; return; }
  echo "posting to YouTube Shorts ..." >&2
  "$R/.venv/bin/python3" "$R/reelkit/insights/yt_post.py" "$2" --caption-file "$3" --reel "$1" --yes < /dev/null 2>&1 | tee -a "$R/logs/post-$1.log" >&2
  (( ${pipestatus[1]} == 0 )) && echo ok || echo failed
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
  mirror) sync_issue && echo "queue copied to issue #$(cat "$R/library/queue_issue")";;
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
      v=$(field "$n" 4); cap="$R/reels/$n/caption.txt"; plog="$R/logs/post-$n.log"
      echo "posting $v with reels/$n/caption.txt ..."
      "$R/.venv/bin/python3" "$R/reelkit/insights/ig_post.py" "$v" --caption-file "$cap" --yes ${FORCE:+--force} 2>&1 | tee -a "$plog"
      rc=${pipestatus[1]}   # the uploader's status, not tee's (issue #9)
      if (( rc == 4 )); then
        echo "$n: not posted (spacing rule, see above). Nothing was uploaded; the stage stays built-waiting." >&2; exit 4
      elif (( rc == 5 )); then
        echo "$n: not posted: this video file is already on Instagram (see above). Nothing was uploaded; the stage stays built-waiting." >&2; exit 5
      elif (( rc != 0 )); then
        echo "$n: the Instagram upload failed; the stage stays built-waiting. Running the same command again checks the earlier upload first and will not post twice." >&2; exit 1
      fi
      link=$(grep -o 'https://www.instagram.com/[^ ]*' "$plog" | tail -1)
      put "$n" posted "$v" "$link yt=pending"   # recorded before YouTube starts, so a crash there still leaves it posted
      echo "$n: on Instagram: $link"
      yt=$(yt_post "$n" "$v" "$cap")
      put "$n" posted "$v" "$link yt=$yt"
      case $yt in
        ok) echo "$n: posted to Instagram and YouTube. The next runs record it and write its postmortem at 24 h and 72 h.";;
        off) echo "$n: posted to Instagram (YouTube is not signed in: docs/youtube-setup.md, then reelkit/loop.sh retry yt $n).";;
        *) echo "$n: posted to Instagram; the YouTube upload failed. Check YouTube Studio, then reelkit/loop.sh retry yt $n" >&2;;
      esac
    fi;;
  retry)
    [[ "$2" == yt ]] || { echo "retry takes: yt <name>" >&2; exit 2; }
    need "$3"; n="$3"
    [[ "$(stage_of "$n")" == posted ]] || { echo "$n is not posted (stage: $(stage_of "$n"))" >&2; exit 2; }
    note=$(field "$n" 5); [[ "$note" == *yt=ok* ]] && { echo "$n is already on YouTube"; exit 0; }
    owner_only "$@"
    [[ -f "$R/.youtube/request.token" ]] || { echo "not signed in to YouTube: docs/youtube-setup.md" >&2; exit 2; }
    yt=$(yt_post "$n" "$(field "$n" 4)" "$R/reels/$n/caption.txt")
    put "$n" posted "$(field "$n" 4)" "${note%% yt=*} yt=$yt"
    [[ $yt == ok ]] && echo "$n: posted to YouTube" || { echo "$n: the YouTube upload failed again (see above)" >&2; exit 1; };;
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
  *) sed -n 2,20p "$0";;
esac
