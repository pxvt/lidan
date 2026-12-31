#!/usr/bin/env bash
# Generates genesis and 4 validator keys. Output (networkFiles/, nodes/) is git-ignored.
set -euo pipefail
cd "$(dirname "$0")"
IMAGE="${BESU_IMAGE:-hyperledger/besu:24.12.0}"
SRC="$PWD"
STATE="${LIDAN_STATE_DIR:-$SRC}"   # keep outside the checkout when deploying from CI
mkdir -p "$STATE" && cd "$STATE"
[ -e networkFiles ] && { echo "$STATE/networkFiles exists; remove it to start a new chain" >&2; exit 1; }
docker run --rm --user "$(id -u):$(id -g)" -v "$SRC/qbftConfigFile.json:/config.json:ro" -v "$PWD:/work" "$IMAGE" \
  operator generate-blockchain-config --config-file=/config.json --to=/work/networkFiles --private-key-file-name=key

mkdir -p nodes
peers=()
i=1
for dir in networkFiles/keys/*/; do
  mkdir -p "nodes/node$i"
  cp "$dir/key" "$dir/key.pub" "nodes/node$i/"
  pub=$(sed 's/^0x//' "$dir/key.pub")
  peers+=("\"enode://${pub}@172.28.0.1${i}:30303\"")
  i=$((i + 1))
done
(IFS=,; echo "[${peers[*]}]") > nodes/static-nodes.json
cp networkFiles/genesis.json nodes/genesis.json
