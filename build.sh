#!/bin/sh
# Builds the patch file from src/. Run in Git Bash or Linux (needs GNU tar).
#   sh build.sh                    jibo-skills-page.tar.gz (2019 firmware)
#   sh build.sh --with-2019-page   also packs stockpage-2019/ (Jibo Inc.'s own page, not in this repository), so
#                                  robots with the older 2018 page work too: jibo-skills-page-with-2019-page.tar.gz
cd "$(dirname "$0")" || exit 1
grep -rq "$(printf '\r')" src && { echo "src/ has Windows line ends; fix that first"; exit 1; }
OUT=jibo-skills-page.tar.gz; ADD=
[ "$1" = --with-2019-page ] && { OUT=jibo-skills-page-with-2019-page.tar.gz; ADD="-C .. stockpage-2019"; }
tar --owner=0 --group=0 --numeric-owner --sort=name --mtime='2026-12-19 00:00:00Z' --mode='u=rw,go=r,a+X' \
    --transform='s/^stockpage-2019/stockpage/' -czf $OUT -C src install.sh page $ADD && ls -l $OUT
