#!/bin/sh
# The nginx image runs every executable *.sh file in /docker-entrypoint.d before it starts nginx.
set -eu

# nginx needs a resolver to look up the API name at request time.
# Docker uses 127.0.0.11. Fly uses an IPv6 address, which needs [brackets].
ns=$(awk '/^nameserver/ {print $2; exit}' /etc/resolv.conf)
case "$ns" in *:*) ns="[$ns]" ;; esac
echo "resolver ${ns:-127.0.0.11} valid=10s;" > /etc/nginx/dns.conf
