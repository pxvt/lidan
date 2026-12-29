#!/usr/bin/env bash
# Throw-away CA; needs CERT_DIR and CHAIN_LAN_IP.
set -euo pipefail
mkdir -p "$CERT_DIR" && cd "$CERT_DIR"
openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.crt -days 1 -subj "/CN=ci-ca"
issue() {
  openssl req -newkey rsa:2048 -nodes -keyout "$1.key" -out "$1.csr" -subj "/CN=$2"
  printf 'subjectAltName=DNS:%s\n' "$2" > "$1.ext"
  openssl x509 -req -in "$1.csr" -CA ca.crt -CAkey ca.key -CAcreateserial -out "$1.crt" -days 1 -extfile "$1.ext"
}
issue tls blockchain.lab.local
issue host1 host1.lab.local
issue other backend.lab.local
cd "$GITHUB_WORKSPACE"
docker compose -f network/docker-compose.yml -f network/docker-compose.rpc-proxy.yml up -d rpc-proxy
sleep 5
call() {
  curl -s -o /dev/null -w '%{http_code}' --resolve "blockchain.lab.local:8545:$CHAIN_LAN_IP" --cacert "$CERT_DIR/ca.crt" \
    -H 'content-type: application/json' -d '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}' "$@" https://blockchain.lab.local:8545
}
host=$(call --cert "$CERT_DIR/host1.crt" --key "$CERT_DIR/host1.key")
other=$(call --cert "$CERT_DIR/other.crt" --key "$CERT_DIR/other.key")
none=$(call)
echo "host=$host other=$other none=$none"
[ "$host" = 200 ] && [ "$other" = 403 ] && [ "$none" != 200 ]
