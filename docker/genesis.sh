#!/usr/bin/env bash
# One-shot: QBFT genesis, 4 validator keys and static peers into the shared volume.
set -euo pipefail
[ -f /chain/.done ] && exit 0
rm -rf /tmp/gen /chain/nodes
/opt/besu/bin/besu operator generate-blockchain-config --config-file=/config/qbftConfigFile.json --to=/tmp/gen --private-key-file-name=key
peers=""
i=1
for dir in /tmp/gen/keys/*/; do
  mkdir -p "/chain/nodes/node$i"
  cp "$dir/key" "/chain/nodes/node$i/key"
  pub=$(sed 's/^0x//' "$dir/key.pub")
  peers="$peers${peers:+,}\"enode://$pub@172.29.0.1$i:30303\""
  i=$((i + 1))
done
echo "[$peers]" > /chain/static-nodes.json
cp /tmp/gen/genesis.json /chain/genesis.json
touch /chain/.done
