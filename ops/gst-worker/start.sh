#!/bin/sh
set -eu
test -s /run/gst-vnc
Xvfb "$DISPLAY" -screen 0 1440x960x24 -nolisten tcp &
display=$!
sleep 1
kill -0 "$display"
x11vnc -display "$DISPLAY" -passwdfile /run/gst-vnc -rfbport 5900 -forever -nevershared -noclipboard -noxdamage -quiet &
viewer=$!
node dist/gstWorker.js &
worker=$!
trap 'kill "$worker" "$viewer" "$display" 2>/dev/null || true; exit 0' TERM INT
while kill -0 "$worker" && kill -0 "$viewer" && kill -0 "$display"; do sleep 3; done
exit 1
