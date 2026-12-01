#!/usr/bin/env bash
# Fails if an app's copy of the modules was edited, or has files the release didn't
# copy. Run it in the app's CI:
#
#   tools/check-copy.sh site/js/c8
#
# Only needs coreutils, so an app can also inline the same two checks. Installed
# packages (node_modules, from the browser tests' npm install) are left out.
# Exit codes: 0 unchanged, 1 changed, 2 called wrong.
set -euo pipefail

[ $# -eq 1 ] || { echo "usage: check-copy.sh <target dir>" >&2; exit 2; }
cd "$1" || exit 2
[ -f SHA256SUMS ] || { echo "check-copy: $1/SHA256SUMS missing: copy the modules with vendor.sh" >&2; exit 1; }

sha256sum --check --strict --quiet SHA256SUMS || {
  echo "check-copy: files in $1 differ from the release they claim. Change them in concatn8-modules and copy the new release in." >&2
  exit 1
}
extra=$(comm -13 <(awk '{print $2}' SHA256SUMS | sort) <(find . -type f ! -path ./config.js ! -path ./SHA256SUMS ! -path '*/node_modules/*' | sed 's|^\./||' | sort))
[ -z "$extra" ] || { echo "check-copy: files in $1 that no release copied: $extra" >&2; exit 1; }
