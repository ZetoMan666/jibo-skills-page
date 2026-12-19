#!/bin/sh
# Builds the patch file jibo-skills-page.tar.gz from src/. Run in Git Bash or Linux (needs GNU tar):  sh build.sh
cd "$(dirname "$0")" || exit 1
grep -rq "$(printf '\r')" src && { echo "src/ has Windows line ends; fix that first"; exit 1; }
tar --owner=0 --group=0 --numeric-owner --sort=name --mtime='2026-12-19 00:00:00Z' --mode='u=rw,go=r,a+X' \
    -czf jibo-skills-page.tar.gz -C src install.sh page oldpage && ls -l jibo-skills-page.tar.gz
