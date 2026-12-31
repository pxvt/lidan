#!/usr/bin/env bash
# One-time CA setup. STEPPATH chooses where CA state lives (never inside the repo).
set -euo pipefail
: "${PKI_PASSWORD_FILE:?file holding the CA/provisioner password (chmod 600)}"
config="$(step path)/config/ca.json"
[ -e "$config" ] && { echo "CA already exists: $config" >&2; exit 1; }
step ca init --deployment-type standalone --name "TrustChain Lab CA" --dns ca.lab.local --address :9000 \
  --provisioner admin --password-file "$PKI_PASSWORD_FILE" --provisioner-password-file "$PKI_PASSWORD_FILE"
# step-ca issues 24h certificates by default; allow 30 days in the lab.
step ca provisioner update admin --x509-max-dur=720h --x509-default-dur=720h --ca-config "$config"
