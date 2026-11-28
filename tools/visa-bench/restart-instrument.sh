#!/bin/sh
# Restarts the strict instrument in the background, on the machine that serves it; its log is instrument.log.
# By its pid file, not `pkill -f`: an ssh command line that names the script would match and kill itself.
cd "$HOME/visa-lab"
if [ -f instrument.pid ]; then
  kill "$(cat instrument.pid)" 2>/dev/null || true
  sleep 1
fi
nohup venv/bin/python -u strict_instrument.py > instrument.log 2>&1 &
echo $! > instrument.pid
