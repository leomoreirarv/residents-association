#!/bin/sh
# Fly mounts a new volume as root, so appuser could not write to it.
# Fix the owner, then drop root for good. "exec" lets the API receive stop signals.
set -eu

chown -R appuser:appuser /data
export HOME=/home/appuser
exec setpriv --reuid=appuser --regid=appuser --init-groups "$@"
