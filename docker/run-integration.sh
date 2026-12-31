#!/usr/bin/env bash
# Inside the test container: wait, deploy, verify, then act as the Server over mTLS.
set -euo pipefail
export CHAIN_RPC=http://validator1:8545 LIDAN_STATE_DIR=/tmp/state
mkdir -p "$LIDAN_STATE_DIR"
node test/integration/wait-blocks.mjs
# Random throw-away keys for this run.
rand() { node -e 'console.log("0x"+require("crypto").randomBytes(32).toString("hex"))'; }
addr() { node -e 'console.log(new (require("ethers").Wallet)(process.argv[1]).address)' "$1"; }
export DEPLOYER_KEY=$(rand) HOST1_KEY=$(rand) HOST2_KEY=$(rand)
export HOST1_ADDRESS=$(addr "$HOST1_KEY") HOST2_ADDRESS=$(addr "$HOST2_KEY")
[ -f keys/public.json ] || npm run keys
npm run deploy
npx hardhat run scripts/verify-deployment.ts --network lab
node --test --test-concurrency=1 test/integration/*.test.mjs
