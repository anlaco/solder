#!/usr/bin/env bash
# LabVIEW 2026 Q3 Community for Linux in an Ubuntu 24.04 distrobox.
#
# Why a container: NI ships packages for Ubuntu 22.04 and 24.04 only, and the development machine runs 26.04;
# the box also keeps NI's repository, services and ~/natinst out of the host system. Its home is separate
# (BOX_HOME) so LabVIEW's preferences and licence files stay in one folder that can be deleted with the box.
#
# Steps, in order (the ones marked "you" need sudo, a licence acceptance or an NI sign-in):
#   scripts/labview-linux.sh host      # you: installs podman and distrobox on the host
#   scripts/labview-linux.sh create    # creates the box (Ubuntu 24.04 with systemd, for NI's services)
#   scripts/labview-linux.sh install   # you: NI's repository and LabVIEW inside the box (several GB)
#   scripts/labview-linux.sh desktop   # you: first start on the desktop, to activate Community
#   scripts/labview-linux.sh snapshot  # saves the box's image and its home (the licence lives there)
#   scripts/labview-linux.sh xvfb      # LabVIEW on a virtual display, for measuring without the desktop
#   scripts/labview-linux.sh server    # LabVIEW on the virtual display with labview-mcp's server VI (DT-138);
#                                      # returns once the server VI listens, LabVIEW stays in the background
set -euo pipefail

readonly BOX_NAME=labview
readonly BOX_IMAGE=docker.io/library/ubuntu:24.04
readonly BOX_HOME="$HOME/.local/share/labview-box/home"
readonly SNAPSHOT_DIR="$HOME/.local/share/labview-box/snapshots"
readonly SNAPSHOT_IMAGE=localhost/labview-box
# Measured 2026-12-20: the package puts this link to /usr/local/natinst/LabVIEW-2026-64/labview.
readonly LABVIEW_EXECUTABLE=/usr/local/bin/labview64
readonly NI_ZIP="$HOME/Descargas/ni-labview-2026-community-26.3.3_linux.zip"
readonly NI_REPO_DEB_PATTERN='*ubuntu2404_all.deb'
readonly NI_PACKAGE=ni-labview-2026-community
# Display 77 is free on this machine and unlike the editor's Xvfb displays; 1920x1080 matches the VM.
readonly XVFB_DISPLAY=:77
readonly XVFB_SCREEN=1920x1080x24
readonly XVFB_SOCKET=/tmp/.X11-unix/X77
# labview-mcp drives LabVIEW for Linux through this VI, which runs when opened and listens on a local TCP
# port (labview-mcp's docs/decisions/2026-12-20-linux-labview.md).
# Beside this repository by default: true on every development machine so far (~/Proyectos, and since
# 2026-12-23 a folder on another disk).
readonly LABVIEW_MCP_DIR="${LABVIEW_MCP_DIR:-$(cd "$(dirname "$0")/../.." && pwd)/labview-mcp}"
readonly SERVER_VI="$LABVIEW_MCP_DIR/src/labview_mcp/helper_vis/labview-mcp Server.vi"
readonly SERVER_VI_PORT="${LABVIEW_MCP_SERVER_VI_PORT:-47125}"
readonly SERVER_VI_START_SECONDS=120
# LabVIEW uses under 1 GB. A VI that asks for a huge array took 12 GB on 2026-12-25 and left the whole computer without memory for three
# hours, the runs beside it included: over this, only the box is short of it.
readonly BOX_MEMORY=5g
readonly SERVER_LOG="$HOME/.local/share/labview-box/server.log"

# Every command enters the box with --no-workdir: otherwise distrobox first changes to the host's current folder,
# and the box may not be let into it (a folder under /media opened to the user only by an ACL is refused with
# "OCI permission denied", measured 2026-12-23).
readonly ENTER_BOX=(distrobox enter --no-workdir "$BOX_NAME" --)

# distrobox 1.7 (Ubuntu 24.04's package) runs nothing and still returns 0 when handed a multi-line `bash -c`
# script, and it expands any `$` in its arguments again (both measured 2026-12-23). So a script goes to the box
# as a file in the box's home; the terminal stays its standard input, for apt's questions.
run_script_in_box() {
    local script=$1
    local script_file status=0
    script_file=$(mktemp -p "$BOX_HOME" box-script.XXXXXX)
    printf '%s\n' "$script" >"$script_file"
    "${ENTER_BOX[@]}" bash "$script_file" || status=$?
    rm -f "$script_file"
    return "$status"
}

install_host_tools() {
    sudo apt install -y podman distrobox
}

# desktop-file-utils: NI's ni-help-launcher runs update-desktop-database after installing but does not
# depend on it, and the bare Ubuntu image lacks it; labviewcommunity links libGLU.so.1 and its CEF links NSS,
# also undeclared (all measured 2026-12-20). libglib2.0-bin brings gdbus, for open_web_pages_on_host.
create_box() {
    mkdir -p "$BOX_HOME"
    distrobox create --name "$BOX_NAME" --image "$BOX_IMAGE" --home "$BOX_HOME" --init \
        --additional-packages "systemd libpam-systemd desktop-file-utils libglu1-mesa libnss3 libglib2.0-bin xvfb xdotool x11-utils imagemagick unzip"
}

install_labview() {
    local unpack_dir status=0
    unpack_dir=$(mktemp -d -p "$BOX_HOME")  # the box sees its own home, not necessarily the host's /tmp
    unzip -q "$NI_ZIP" "$NI_REPO_DEB_PATTERN" -d "$unpack_dir"
    run_script_in_box "set -e
sudo apt install -y $unpack_dir/$NI_REPO_DEB_PATTERN
sudo apt update
sudo apt install $NI_PACKAGE" || status=$?
    rm -rf "$unpack_dir"  # by hand, not by a trap: `set -e` leaves before a RETURN trap would run
    [[ $status -eq 0 ]] || exit "$status"
    open_web_pages_on_host
}

# LabVIEW opens web pages with xdg-open; Community activation is an OAuth sign-in at auth.ni.com that
# comes back to LabVIEW at http://127.0.0.1:23520/ (measured 2026-12-20 with strace). The box has no
# browser, so its xdg-open asks the desktop's OpenURI portal to open the address. distrobox-host-exec does
# not work here: it needs Flatpak on the host. The box runs its own systemd, hence its own session bus, so
# the host's bus is named explicitly. Each call is logged in the box's /tmp/xdg-open.log.
open_web_pages_on_host() {
    # distrobox 1.7 leaves here a link to the host's distrobox-host-exec, mounted read-only (measured
    # 2026-12-23): tee would follow it and fail, so the link goes first.
    "${ENTER_BOX[@]}" sudo rm -f /usr/local/bin/xdg-open
    "${ENTER_BOX[@]}" sudo tee /usr/local/bin/xdg-open >/dev/null <<'EOF'
#!/bin/sh
echo "$(date +%T) xdg-open $*" >> /tmp/xdg-open.log
export DBUS_SESSION_BUS_ADDRESS=unix:path=/run/host/run/user/1000/bus
exec gdbus call --session --dest org.freedesktop.portal.Desktop \
    --object-path /org/freedesktop/portal/desktop \
    --method org.freedesktop.portal.OpenURI.OpenURI "" "$1" "{}" >> /tmp/xdg-open.log 2>&1
EOF
    "${ENTER_BOX[@]}" sudo chmod 755 /usr/local/bin/xdg-open
}

# The activation is a file in the box's home (natinst/.config/LabVIEW-2026/.lvce.2026.lc, measured
# 2026-12-20), not in its image, so a snapshot is both: the image by podman, the home as a tarball.
save_snapshot() {
    local stamp
    stamp=$(date +%Y%m%d-%H%M)
    mkdir -p "$SNAPSHOT_DIR"
    podman container commit "$BOX_NAME" "$SNAPSHOT_IMAGE:$stamp"
    tar -czf "$SNAPSHOT_DIR/home-$stamp.tar.gz" -C "$BOX_HOME" .
    echo "Saved image $SNAPSHOT_IMAGE:$stamp and $SNAPSHOT_DIR/home-$stamp.tar.gz"
}

start_on_desktop() {
    "${ENTER_BOX[@]}" "$LABVIEW_EXECUTABLE"
}

start_on_virtual_display() {
    run_script_in_box "Xvfb $XVFB_DISPLAY -screen 0 $XVFB_SCREEN -nolisten tcp &
sleep 1
DISPLAY=$XVFB_DISPLAY exec $LABVIEW_EXECUTABLE"
}

start_virtual_display_once() {
    [[ -S "$XVFB_SOCKET" ]] && return
    run_script_in_box "setsid Xvfb $XVFB_DISPLAY -screen 0 $XVFB_SCREEN -nolisten tcp >/dev/null 2>&1 < /dev/null &"
    for _ in $(seq 20); do [[ -S "$XVFB_SOCKET" ]] && return; sleep 0.5; done
    echo "Xvfb did not start on $XVFB_DISPLAY" >&2; exit 1
}

server_vi_listens() {
    (exec 3<>"/dev/tcp/127.0.0.1/$SERVER_VI_PORT") 2>/dev/null
}

# LabVIEW asks once per session before running a VI marked "Run when opened"; with nobody to answer on the
# virtual display the server VI would never start. "Remember this choice", ticked once on the desktop, is
# kept per VI (path and GUID) in the box's natinst/LabVIEW Data/RunWhenOpenedPermissions.json (measured
# 2026-12-20), so it allows this VI only.
start_server() {
    if server_vi_listens; then echo "The server VI already listens on $SERVER_VI_PORT"; return; fi
    [[ -f "$SERVER_VI" ]] || { echo "No server VI at $SERVER_VI (set LABVIEW_MCP_DIR)" >&2; exit 1; }
    start_virtual_display_once
    podman update --memory "$BOX_MEMORY" --memory-swap "$BOX_MEMORY" "$BOX_NAME" >/dev/null
    DISPLAY=$XVFB_DISPLAY setsid "${ENTER_BOX[@]}" env DISPLAY=$XVFB_DISPLAY "$LABVIEW_EXECUTABLE" "$SERVER_VI" >"$SERVER_LOG" 2>&1 < /dev/null &
    for _ in $(seq "$SERVER_VI_START_SECONDS"); do
        if server_vi_listens; then echo "The server VI listens on $SERVER_VI_PORT (display $XVFB_DISPLAY)"; return; fi
        sleep 1
    done
    echo "The server VI did not listen within $SERVER_VI_START_SECONDS s; is a dialog waiting on $XVFB_DISPLAY?" >&2
    exit 1
}

case "${1:-}" in
    host) install_host_tools ;;
    create) create_box ;;
    install) install_labview ;;
    desktop) start_on_desktop ;;
    snapshot) save_snapshot ;;
    xvfb) start_on_virtual_display ;;
    server) start_server ;;
    *) sed -n '2,18p' "$0"; exit 1 ;;
esac
