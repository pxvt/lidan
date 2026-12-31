#!/usr/bin/env bash
set -euo pipefail
dc() { docker compose -f "${COMPOSE:-network/docker-compose.yml}" "$@"; }
height() {
  curl -sf -m 3 -H 'content-type: application/json' -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' \
    http://127.0.0.1:8545 | sed -n 's/.*"result":"\(0x[0-9a-f]*\)".*/\1/p'
}
dc stop validator3 validator4
sleep 6
a=$(height); sleep 10; b=$(height)
dc start validator3 validator4
echo "without quorum: $a -> $b"
[ -n "$a" ] && [ "$a" = "$b" ]
