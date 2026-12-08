#!/usr/bin/env bash
# Builds the kanji breakdown data (部首 and components) into <out-dir> (default
# site/kanji): downloads the latest KANJIDIC2, KRADFILE and RADKFILE from
# jmdict-simplified and KanjiVG's XML, then runs `kanjinexus kanji build`.
# CI runs it for the deploy and for the browser tests; run it locally to try the
# breakdown. Needs gh (signed in, or GH_TOKEN) and go.
#
#   tools/kanji-data.sh [out-dir]
set -euo pipefail

out="${1:-site/kanji}"
case "$out" in /*) ;; *) out="$PWD/$out" ;; esac
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

gh release download --repo scriptin/jmdict-simplified --dir "$tmp" \
  --pattern 'kanjidic2-en-[0-9]*.json.tgz' --pattern 'kradfile-[0-9]*.json.tgz' --pattern 'radkfile-[0-9]*.json.tgz'
gh release download --repo KanjiVG/kanjivg --dir "$tmp" --pattern 'kanjivg-[0-9]*.xml.gz'
for f in "$tmp"/*.tgz; do tar -xzf "$f" -C "$tmp"; done
gunzip "$tmp"/kanjivg-*.xml.gz

(cd "$(dirname "$0")/.." && go run ./tools/kanjinexus kanji build \
  "$tmp"/kanjidic2-en-*.json "$tmp"/kradfile-*.json "$tmp"/radkfile-*.json "$tmp"/kanjivg-*.xml "$out")
