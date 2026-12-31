#!/usr/bin/env bash
# Usage: issue.sh <name>.lab.local [extra SAN, e.g. an IP ...]
# Writes $PKI_OUT/<name>.lab.local/{tls.crt,tls.key,ca.crt}. step-ca must be running.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
name="${1:-}"
[[ "$name" =~ ^[a-z0-9-]+\.lab\.local$ ]] || { echo "usage: issue.sh <name>.lab.local [SAN...]" >&2; exit 2; }
: "${PKI_PASSWORD_FILE:?provisioner password file}"
shift
out="${PKI_OUT:-$here/../out}/$name"
root="${CA_ROOT:-$(step path)/certs/root_ca.crt}"
sans=(--san "$name" --san "${name%%.*}")
for s in "$@"; do sans+=(--san "$s"); done
umask 077
mkdir -p "$out"
step ca certificate "$name" "$out/tls.crt" "$out/tls.key" "${sans[@]}" --not-after 720h \
  --provisioner admin --provisioner-password-file "$PKI_PASSWORD_FILE" --force
cp "$root" "$out/ca.crt"
chmod 600 "$out/tls.key"
chmod 644 "$out/tls.crt" "$out/ca.crt"
bash "$here/check.sh" "$out" "$name"
