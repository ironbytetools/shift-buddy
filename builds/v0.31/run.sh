#!/bin/bash
cd "$(dirname "$0")" || exit 1
python3 -m http.server 8000 &
sleep 1
open http://localhost:8000/
wait
