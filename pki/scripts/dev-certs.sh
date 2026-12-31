#!/bin/sh
# Local modes only: throw-away CA with openssl, no step-ca needed. Existing certificates are kept.
# Usage: dev-certs.sh [output dir]   -> <out>/<service>/{*.crt,*.key,ca.crt}
set -eu
out="${1:-runtime/certs}"
ca="$out/.ca"
mkdir -p "$ca"
if [ ! -f "$ca/ca.key" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=lidan dev CA" \
    -addext "basicConstraints=critical,CA:TRUE" -addext "keyUsage=critical,keyCertSign,cRLSign" \
    -keyout "$ca/ca.key" -out "$ca/ca.crt" 2>/dev/null
  chmod 600 "$ca/ca.key"
fi
issue() { # dir file common-name SAN-list
  d="$out/$1"
  [ -f "$d/$2.crt" ] && return 0
  mkdir -p "$d"
  openssl req -newkey rsa:2048 -nodes -subj "/CN=$3" -keyout "$d/$2.key" -out "$ca/req.csr" 2>/dev/null
  printf 'subjectAltName=%s\nextendedKeyUsage=serverAuth,clientAuth\nkeyUsage=digitalSignature,keyEncipherment\n' "$4" > "$ca/ext"
  openssl x509 -req -in "$ca/req.csr" -CA "$ca/ca.crt" -CAkey "$ca/ca.key" -CAcreateserial \
    -days 30 -extfile "$ca/ext" -out "$d/$2.crt" 2>/dev/null
  cp "$ca/ca.crt" "$d/ca.crt"
  # Containers run under different uids. The 0700 parent directory keeps other host users out.
  chmod 644 "$d/$2.key" "$d/$2.crt" "$d/ca.crt"
  echo "issued $1/$2 ($3)"
}
issue gonna      host    host1.lab.local      "DNS:host1.lab.local,DNS:gonna,DNS:localhost,IP:127.0.0.1"
issue redis      redis   host1.lab.local      "DNS:host1.lab.local,DNS:redis"
issue host1      tls     host1.lab.local      "DNS:host1.lab.local"
issue frontend   tls     app1.lab.local       "DNS:app1.lab.local,DNS:localhost,IP:127.0.0.1"
issue backend    backend backend.lab.local    "DNS:backend.lab.local,DNS:backend"
issue blockchain tls     blockchain.lab.local "DNS:blockchain.lab.local,DNS:rpc-proxy"
