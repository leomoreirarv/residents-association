#!/bin/sh
# The nginx image runs every executable *.sh file in /docker-entrypoint.d before it starts nginx.
set -eu

# 1. DNS. nginx needs a resolver to look up the API name at request time.
#    Docker uses 127.0.0.11. Fly uses an IPv6 address, which needs [brackets].
ns=$(awk '/^nameserver/ {print $2; exit}' /etc/resolv.conf)
case "$ns" in *:*) ns="[$ns]" ;; esac
echo "resolver ${ns:-127.0.0.11} valid=10s;" > /etc/nginx/dns.conf

# 2. Password. The app never starts without a password, unless you turn it off on purpose.
if [ "${DISABLE_AUTH:-}" = "1" ]; then
  echo "auth_basic off;" > /etc/nginx/auth.conf
  echo "WARNING: the password check is OFF (DISABLE_AUTH=1). Use this only on your own computer." >&2
elif [ -n "${BASIC_AUTH_USER:-}" ] && [ -n "${BASIC_AUTH_HASH:-}" ]; then
  printf '%s:%s\n' "$BASIC_AUTH_USER" "$BASIC_AUTH_HASH" > /etc/nginx/.htpasswd
  printf 'auth_basic "Residents Association";\nauth_basic_user_file /etc/nginx/.htpasswd;\n' > /etc/nginx/auth.conf
else
  echo "ERROR: set BASIC_AUTH_USER and BASIC_AUTH_HASH, or set DISABLE_AUTH=1 for local use." >&2
  exit 1
fi
