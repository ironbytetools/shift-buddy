#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! python3 -c "import ssl" >/dev/null 2>&1; then
  echo "Python 3 is missing. Run: xcode-select --install"
  exit 1
fi
if command -v caffeinate >/dev/null; then
  exec caffeinate -dis python3 laptop/server.py --open "$@"
fi
exec python3 laptop/server.py --open "$@"
