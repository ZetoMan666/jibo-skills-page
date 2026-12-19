#!/bin/sh
# Jibo Skills page upgrade, for macOS and Linux:  sh jibo-skills-page.sh <robot ip> [check|apply|undo]
IP=$1; CMD=${2:-check}
case "$CMD" in check|apply|undo) ;; *) IP= ;; esac
[ -n "$IP" ] || { echo "use: sh jibo-skills-page.sh <robot ip> [check|apply|undo]"; exit 1; }
cd "$(dirname "$0")" || exit 1
D=/tmp/jibo-skills-page
ssh "root@$IP" "rm -rf $D; mkdir $D && gzip -dc | tar xf - -C $D && sh $D/install.sh $CMD; R=\$?; rm -rf $D; exit \$R" < jibo-skills-page.tar.gz
