#!/usr/bin/env bash
# Usage: check.sh <cert dir> <dns name> [min days left, default 7]
set -euo pipefail
dir="${1:?cert dir}"; name="${2:?dns name}"; days="${3:-7}"
die() { echo "FAIL $dir: $*" >&2; exit 1; }
openssl verify -CAfile "$dir/ca.crt" -untrusted "$dir/tls.crt" "$dir/tls.crt" >/dev/null || die "not signed by ca.crt, or expired"
openssl x509 -in "$dir/tls.crt" -noout -checkhost "$name" | grep -q "does match" || die "certificate is not for $name"
cert_pub=$(openssl x509 -in "$dir/tls.crt" -noout -pubkey)
key_pub=$(openssl pkey -in "$dir/tls.key" -pubout)
[ "$cert_pub" = "$key_pub" ] || die "key does not match certificate"
openssl x509 -in "$dir/tls.crt" -noout -checkend $((days * 86400)) >/dev/null || die "expires within $days days"
echo "ok   $dir ($name, $(openssl x509 -in "$dir/tls.crt" -noout -enddate))"
