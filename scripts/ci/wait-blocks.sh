#!/usr/bin/env bash
# Waits until the chain produces blocks.
set -euo pipefail
for _ in $(seq 60); do
  n=$(curl -s -m 2 -H 'content-type: application/json' \
      -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' http://127.0.0.1:8545 | sed -n 's/.*"result":"\(0x[0-9a-f]*\)".*/\1/p' || true)
  if [ -n "$n" ] && [ $((n)) -gt 0 ]; then echo "block $((n))"; exit 0; fi
  sleep 2
done
echo "no blocks after 120 s" >&2; exit 1
