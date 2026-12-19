#!/bin/sh
# Jibo Skills page upgrade (web page on port 8779 only). Runs on the robot:
#   sh install.sh check    look only, change nothing
#   sh install.sh apply    back up the page, then install the new look
#   sh install.sh undo     put the original page back
# Touches only the page's own folder, plus one backup folder in /var/jibo. No skill, service or setting is changed.
VERSION=1.1.2
MODE=${1:-check}
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$JIBO_TEST_ROOT                       # empty on a robot; only used to test on copies
SSM=$ROOT/usr/local/bin/jibo-ssm
SKP=$SSM/static/skills-service
BK=$ROOT/var/jibo/skills-page-backup
OURS="jibowork-theme.css jibowork-theme.js jibowork-status.js jibowork-autorefresh.js jibowork-console.js"
OLDPAGE="jibowork-page.css jibowork-page.js"       # our own small page, only for robots with the older page
LINES='jibowork-(theme\.css|theme\.js|status\.js|autorefresh\.js|console\.js)"'

say() { echo "$*"; }
die() { echo "STOPPED: $*"; exit 1; }

[ -f "$SKP/index.html" ] || die "no Skills page found at $SKP. Nothing was changed."
for f in $OURS; do [ -f "$HERE/page/$f" ] || die "the patch is incomplete (missing $f). Nothing was changed."; done
for f in index.html $OLDPAGE; do [ -f "$HERE/oldpage/$f" ] || die "the patch is incomplete (missing $f). Nothing was changed."; done

# new = the page with everything stored on the robot: the new look is added to it.
# old = any other Skills page of Jibo's (the 2018 one loads parts from outside web sites): replaced by our own page.
# own = our own page is already there.
page_kind() {
  if grep -q '"jibowork-page.js"' "$SKP/index.html"; then echo own
  elif grep -q 'href="css/index.css"' "$SKP/index.html" && grep -q '</body>' "$SKP/index.html"; then echo new
  elif grep -q '<title>Skills Service</title>' "$SKP/index.html" && grep -q 'id="grid"' "$SKP/index.html"; then echo old
  else echo unknown; fi
}
installed() {
  for f in $OURS; do
    grep -q "\"$f\"" "$SKP/index.html" && cmp -s "$HERE/page/$f" "$SKP/$f" || return 1
  done
  [ "$(page_kind)" = own ] || return 0
  for f in index.html $OLDPAGE; do cmp -s "$HERE/oldpage/$f" "$SKP/$f" || return 1; done
}

# the page is on a partition that is normally read-only: open it for the change, close it again on any exit
MP= ; WAS_RO=
open_disk() {
  [ -n "$ROOT" ] && return 0
  MP=$(df -P "$SKP" | awk 'NR==2{print $6}')
  awk -v m="$MP" '$2==m{o=$4} END{exit !(o ~ /^ro(,|$)/)}' /proc/mounts && WAS_RO=1
  if [ -n "$WAS_RO" ]; then
    trap close_disk EXIT
    trap 'exit 1' INT TERM HUP
    mount -o remount,rw "$MP" || die "could not open $MP for writing. Nothing was changed."
  fi
}
close_disk() {
  sync
  [ -n "$WAS_RO" ] || return 0
  WAS_RO=
  mount -o remount,ro "$MP" || say "NOTE: $MP is still writable; a reboot sets it back to read-only."
}

KIND=$(page_kind)
case "$MODE" in
check)
  say "Skills page upgrade $VERSION: check only, nothing is changed"
  say "  robot:     $(hostname)"
  say "  service:   jibo-ssm $(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$SSM/package.json" 2>/dev/null | head -n 1)"
  case $KIND in
    new) say "  page:      the new look fits on this page" ;;
    old) say "  page:      older page; it will be replaced by a new page that needs no outside web sites" ;;
    own) say "  page:      our own page for older robots" ;;
    *)   say "  page:      not a page this patch knows" ;;
  esac
  if installed; then say "  new look:  already installed"; else say "  new look:  not installed"; fi
  if [ -f "$BK/DONE" ]; then say "  backup:    $BK"; else say "  backup:    none yet (made by apply)"; fi
  [ $KIND = unknown ] && die "apply would refuse on this robot. Nothing was changed."
  say "OK: ready."
  ;;
apply)
  [ $KIND = unknown ] && die "this robot's Skills page is not one this patch knows. Nothing was changed."
  if installed; then say "Already installed. Nothing to do."; exit 0; fi
  # 1. back up the whole page folder, once; a later run never overwrites the first backup
  if [ ! -f "$BK/DONE" ]; then
    NEED=$(du -sk "$SKP" | awk '{print $1+1024}')
    HAVE=$(df -Pk "$ROOT/var/jibo" | awk 'NR==2{print $4}')
    [ "$HAVE" -gt "$NEED" ] || die "not enough free space for the backup. Nothing was changed."
    rm -rf "$BK"; mkdir -p "$BK" || die "could not make the backup folder. Nothing was changed."
    cp -a "$SKP" "$BK/page" || die "the backup failed. Nothing was changed."
    (cd "$SKP" && find . -type f) | while read f; do cmp -s "$SKP/$f" "$BK/page/$f" || echo "$f"; done > "$BK/bad"
    [ -s "$BK/bad" ] && die "the backup does not match the page. Nothing was changed."
    rm -f "$BK/bad"; sync; echo "$VERSION" > "$BK/DONE"
  fi
  say "Backup: $BK"
  # 2. add the files, 3. switch index.html last, in one step, so the page is never half done
  open_disk
  put() {   # put <folder in the patch> <file>
    cp "$HERE/$1/$2" "$SKP/$2" && chmod 644 "$SKP/$2" && cmp -s "$HERE/$1/$2" "$SKP/$2" || die "could not write $2. Run undo."
  }
  for f in $OURS; do put page $f; done
  if [ $KIND = new ]; then
    grep -vE "$LINES" "$SKP/index.html" | awk '
      { if (!b && index($0, "</body>")) { b=1
          print "<script src=\"jibowork-theme.js\"></script><!-- JiboWork theme: star field -->"
          print "<script src=\"jibowork-status.js\"></script><!-- JiboWork theme: robot status panel -->"
          print "<script src=\"jibowork-autorefresh.js\"></script><!-- JiboWork theme: keep the skill list current -->"
          print "<script src=\"jibowork-console.js\"></script><!-- JiboWork theme: debug log panel -->" }
        print
        if (!c && index($0, "href=\"css/index.css\"")) { c=1
          print "<link rel=\"stylesheet\" href=\"jibowork-theme.css\"><!-- JiboWork theme -->" } }' > "$SKP/index.html.new"
  else
    for f in $OLDPAGE; do put oldpage $f; done
    cp "$HERE/oldpage/index.html" "$SKP/index.html.new"
  fi
  for f in $OURS; do grep -q "\"$f\"" "$SKP/index.html.new" || { rm -f "$SKP/index.html.new"; die "could not prepare index.html. Run undo."; }; done
  chmod 644 "$SKP/index.html.new"; sync
  mv -f "$SKP/index.html.new" "$SKP/index.html" || die "could not switch index.html. Run undo."
  close_disk
  installed || die "the result does not check out. Run undo."
  say "DONE: the new Skills page is installed. Reload http://<robot>:8779 in your browser (no reboot needed)."
  ;;
undo)
  [ -f "$BK/DONE" ] || die "no backup found at $BK. Nothing was changed."
  open_disk
  # copy the saved page back, then remove only the files this patch added
  cp -a "$BK/page/." "$SKP/" || die "could not copy the backup back. Free some space and run undo again."
  for f in $OURS $OLDPAGE index.html.new; do [ -e "$BK/page/$f" ] || rm -f "$SKP/$f"; done
  (cd "$BK/page" && find . -type f) | while read f; do cmp -s "$BK/page/$f" "$SKP/$f" || echo "$f"; done > /tmp/skills-page-undo.bad
  BAD=$(cat /tmp/skills-page-undo.bad); rm -f /tmp/skills-page-undo.bad
  close_disk
  [ -z "$BAD" ] || die "these files do not match the backup: $BAD"
  say "DONE: the original Skills page is back. The backup stays in $BK."
  ;;
*) die "use: check, apply or undo" ;;
esac
