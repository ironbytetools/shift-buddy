#!/bin/bash
cd "$(dirname "$0")" || exit 1

pause_exit() {
  echo
  read -n 1 -s -r -p "Press any key to close."
  exit "$1"
}

latest=$(ls -1 builds 2>/dev/null | grep -E '^v[0-9]+\.[0-9]+$' | sed 's/^v//' | sort -t. -k1,1n -k2,2n | tail -1)

if [ -z "$latest" ]; then
  echo "No builds found in builds/. Nothing to launch."
  pause_exit 1
fi

dir="builds/v$latest"
echo "Launching $(basename "$PWD") v$latest"

app=$(find "$dir" -maxdepth 1 -name '*.app' | head -1)
jar=$(find "$dir" -maxdepth 1 -name '*.jar' | head -1)

if [ -n "$app" ]; then
  open "$app"
elif [ -f "$dir/run.sh" ]; then
  (cd "$dir" && bash run.sh) || pause_exit $?
elif [ -f "$dir/main.py" ]; then
  (cd "$dir" && python3 main.py) || pause_exit $?
elif [ -f "$dir/package.json" ]; then
  (cd "$dir" && npm start) || pause_exit $?
elif [ -n "$jar" ]; then
  java -jar "$jar" || pause_exit $?
elif [ -f "$dir/index.html" ]; then
  open "$dir/index.html"
else
  echo "No launchable entry found in $dir."
  echo "Expected one of: *.app, run.sh, main.py, package.json, *.jar, index.html"
  pause_exit 1
fi
