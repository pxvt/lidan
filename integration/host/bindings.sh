#!/usr/bin/env bash
# Copy into the host repo (scripts/). Reads ABI_VERSION and LIDAN_REPO from deps.env.
set -euo pipefail
source "${DEPS_FILE:-deps.env}"
OUT="${OUT:-internal/chainclient}"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
if [ -n "${ABI_TGZ:-}" ]; then
  cp "$ABI_TGZ" "$tmp/abi.tgz"          # local file, e.g. in CI of lidan
else
  gh release download "$ABI_VERSION" --repo "$LIDAN_REPO" --pattern "abi-$ABI_VERSION.tgz" --output "$tmp/abi.tgz"
fi
tar -xzf "$tmp/abi.tgz" -C "$tmp"
mkdir -p "$OUT"
for pair in IdentityRegistry:identity_registry PolicyContract:policy_contract EvidenceLog:evidence_log RevocationList:revocation_list; do
  name="${pair%%:*}"; file="${pair##*:}"
  abigen --abi "$tmp/build/abi/$name.abi" --bin "$tmp/build/abi/$name.bin" --pkg chainclient --type "$name" --out "$OUT/$file.go"
done
