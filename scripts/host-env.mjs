// Usage: node scripts/host-env.mjs deployments-lab.json host-1 > host.env
import { readFileSync } from 'node:fs';

const [file, hostId] = process.argv.slice(2);
if (!file || !/^host-[12]$/.test(hostId ?? '')) throw new Error('usage: host-env.mjs <deployments.json> host-1|host-2');
const d = JSON.parse(readFileSync(file, 'utf8'));
const lines = [`HOST_ID=${hostId}`, 'CHAIN_RPC=https://blockchain.lab.local:8545', `CHAIN_ID=${d.chainId}`];
for (const k of ['IDENTITY_REGISTRY_ADDR', 'POLICY_CONTRACT_ADDR', 'EVIDENCE_LOG_ADDR', 'REVOCATION_LIST_ADDR']) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(d[k] ?? '')) throw new Error(`bad ${k} in ${file}`);
  lines.push(`${k}=${d[k]}`);
}
if (!/^0x[0-9a-f]{64}$/.test(d.bundleHash ?? '')) throw new Error(`bad bundleHash in ${file}`);
lines.push(`POLICY_BUNDLE_SHA256=${d.bundleHash}`, 'TOKEN_TTL=5m', 'DECISION_CACHE_TTL=30s');
console.log(lines.join('\n'));
