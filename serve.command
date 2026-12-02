#!/bin/bash
# Double-click this file to run Tawuniya VR locally. Keep the window open while you use the site.
# With Node it also runs the Claude API (key set at http://localhost:8090/settings/); without Node, scenes still work, just no AI.
cd "$(dirname "$0")"
PORT=8090
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
( sleep 1; open "http://localhost:$PORT/" ) &
if command -v node >/dev/null 2>&1; then
  [ -d node_modules/@anthropic-ai/sdk ] || npm install --no-audit --no-fund
  PORT=$PORT node server.mjs
else
  echo "Node not found: running without the Claude API."
  echo "Tawuniya VR is running at http://localhost:$PORT/  (close this window to stop)"
  python3 -m http.server $PORT --bind 127.0.0.1
fi
