#!/bin/sh
# Runs an admin command inside the container, as appuser and with the live database.
# Example: ra usage_report
set -eu

cd /code
export DATABASE_PATH="${DATABASE_PATH:-/data/app.db}"
command="$1"
shift
exec /usr/local/bin/entrypoint.sh /usr/local/bin/python -m "app.$command" "$@"
