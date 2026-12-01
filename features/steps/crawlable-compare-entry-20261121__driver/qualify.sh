#!/bin/sh
# Observer qualification only; never edits the candidate or its build output.
set -eu
mode=$1
polarity=$2
root=$(pwd)
slug=crawlable-compare-entry-20261121
control="$root/.kogen/intents/$slug/controls.json"
observer="$root/features/steps/${slug}__driver/check.py"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# The final declared observer runs against a disposable build of real site sources.
tar -cf "$work/start.tar" package.json package-lock.json astro.config.* tailwind.config.mjs src scripts public content menu lib functions branding agent-site.json LICENSE NOTICE README.md
tar -xf "$work/start.tar" -C "$work"
cd "$work"
ln -s "$root/node_modules" node_modules
patch() {
  python3 -I -c 'import json,sys; c=json.load(open(sys.argv[1])); print((c["correct"] if sys.argv[2] == "good" else c["wrong"][0])["files"]["src/design/library.html"]["patch"], end="")' "$control" "$1" > "$work/overlay.diff"
  git apply "$work/overlay.diff"
}
patch good
if [ "$mode:$polarity" = entry:bad ]; then
  patch bad
fi
if [ "$mode:$polarity" = selection:bad ]; then
  # Keep the two-stack route valid, but fail to disable the fourth box at three.
  python3 -I - <<'PY'
from pathlib import Path
p = Path('public/design/interactive.js')
s = p.read_text()
old = 'b.disabled = !b.checked && n >= MAX;'
assert s.count(old) == 1
p.write_text(s.replace(old, 'b.disabled = !b.checked && n > MAX;'))
PY
fi
npm run build > "$work/build.log" 2>&1 || { cat "$work/build.log"; exit 1; }
if [ "$mode:$polarity" = metadata:bad ]; then
  # Qualify sitemap observation without touching either compare page or its links.
  python3 -I - <<'PY'
from pathlib import Path
p = Path('dist/sitemap.xml')
s = p.read_text()
old = '<loc>https://stack.menu/compare/</loc>'
assert s.count(old) == 1
p.write_text(s.replace(old, '<loc>https://stack.menu/compare/?stacks=astro-content</loc>'))
PY
fi
case "$mode:$polarity" in
  entry:good|selection:good)
    python3 -I "$observer" "$mode" 1440 900 > /dev/null
    python3 -I "$observer" "$mode" 390 844 > /dev/null ;;
  metadata:good) python3 -I "$observer" "$mode" > /dev/null ;;
  entry:bad|selection:bad) exec_status=0; python3 -I "$observer" "$mode" 390 844 || exec_status=$?; exit "$exec_status" ;;
  metadata:bad) exec_status=0; python3 -I "$observer" "$mode" || exec_status=$?; exit "$exec_status" ;;
  *) exit 2 ;;
esac
printf '%s accepted\n' "$mode"
