#!/bin/sh
# Installs the strict instrument on a Linux machine reached by ssh (a Raspberry Pi in the bench) and starts it.
# Usage: tools/visa-bench/deploy.sh user@host
# Needs on the target: python3, python3-venv, git and a running rpcbind (Raspberry Pi OS has them).
set -eu
target="${1:?usage: deploy.sh user@host}"
bench_folder="$(dirname "$0")"

ssh "$target" 'mkdir -p ~/visa-lab'
scp -q "$bench_folder/strict_instrument.py" "$bench_folder/restart-instrument.sh" "$target:visa-lab/"
ssh "$target" 'set -e
cd ~/visa-lab
chmod +x restart-instrument.sh
# The VXI-11 server is third-party (MIT, Coburn Wightman): cloned here, never copied into Solder.
test -d python-vxi11-server || git clone -q https://github.com/coburnw/python-vxi11-server.git
# Python 3.13 removed xdrlib, which the server imports; standard-xdrlib brings it back.
test -d venv || python3 -m venv venv
venv/bin/pip install -q standard-xdrlib
./restart-instrument.sh
sleep 2
tail -n 3 instrument.log'
