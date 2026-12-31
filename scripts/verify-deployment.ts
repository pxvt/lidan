// Read-only post-deploy check.
import { ethers, network } from 'hardhat';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const b32 = (s: string) => ethers.encodeBytes32String(s);
const fail: string[] = [];
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };

async function main() {
  const d = JSON.parse(readFileSync(`${process.env.LIDAN_STATE_DIR || '.'}/deployments-${network.name}.json`).toString());
  check(Number((await ethers.provider.getNetwork()).chainId) === d.chainId, 'chain id');
  for (const k of ['IDENTITY_REGISTRY_ADDR', 'POLICY_CONTRACT_ADDR', 'EVIDENCE_LOG_ADDR', 'REVOCATION_LIST_ADDR']) {
    check((await ethers.provider.getCode(d[k])) !== '0x', `code at ${k}`);
  }
  const at = async (n: string, a: string) => (await ethers.getContractAt(n, a)) as any;
  const policy = await at('PolicyContract', d.POLICY_CONTRACT_ADDR);
  const state = await policy.getState();
  const local = '0x' + createHash('sha256').update(readFileSync('spec/policy-bundle-v7.json')).digest('hex');
  check(state.hash_ === local, 'bundle hash matches spec/ (fails after a newer bundle is published)');

  const evidence = await at('EvidenceLog', d.EVIDENCE_LOG_ADDR);
  const revocation = await at('RevocationList', d.REVOCATION_LIST_ADDR);
  const OPERATOR = ethers.id('OPERATOR');
  for (const [i, host] of [process.env.HOST1_ADDRESS, process.env.HOST2_ADDRESS].entries()) {
    if (!host) { check(false, `HOST${i + 1}_ADDRESS not set`); continue; }
    check((await evidence.hostOf(host)) === b32(`host-${i + 1}`), `host-${i + 1} bound`);
    check(await policy.hasRole(OPERATOR, host), `host-${i + 1} may toggle rules`);
    check(await revocation.hasRole(OPERATOR, host), `host-${i + 1} may revoke`);
  }
  const identity = await at('IdentityRegistry', d.IDENTITY_REGISTRY_ADDR);
  const expected = JSON.parse(readFileSync('config/identities.json').toString()).length;
  check((await identity.userIds()).length >= expected, `at least ${expected} identities`);

  const before = await ethers.provider.getBlockNumber();
  await new Promise((r) => setTimeout(r, 6000));
  const latest = (await ethers.provider.getBlock('latest'))!;
  check(latest.number > before, 'blocks advancing');
  check(Date.now() / 1000 - latest.timestamp < 10, 'latest block younger than 10 s');
  if (fail.length) throw new Error(`${fail.length} check(s) failed`);
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });
