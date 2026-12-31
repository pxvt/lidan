// Plays the Server (Host) role against the real chain, through the mTLS proxy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import https from 'node:https';
import { Contract, FetchRequest, JsonRpcProvider, Network, Wallet, encodeBytes32String as b32 } from 'ethers';
import { chain, merkleRoot, merkleProof, ZERO } from '../../lib/evidence.mjs';

const RPC = 'https://rpc-proxy:8545';
const cert = (name) => ({
  ca: readFileSync('/certs/host1/ca.crt'),
  ...(name && { cert: readFileSync(`/certs/${name}/${name === 'backend' ? 'backend' : 'tls'}.crt`),
                key: readFileSync(`/certs/${name}/${name === 'backend' ? 'backend' : 'tls'}.key`) }),
});

function call(tls, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, ...tls }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ statusCode: res.statusCode, statusMessage: res.statusMessage, headers: {}, body: new Uint8Array(Buffer.concat(parts)) }));
    });
    req.on('error', reject);
    req.setTimeout(10000, () => req.destroy(new Error('timeout')));
    req.end(body);
  });
}
const PING = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] });

const dep = JSON.parse(readFileSync(`${process.env.LIDAN_STATE_DIR}/deployments-lab.json`));
const request = new FetchRequest(RPC);
request.getUrlFunc = (r) => call(cert('host1'), r.body);
const provider = new JsonRpcProvider(request, Network.from(dep.chainId), { staticNetwork: true, batchMaxCount: 1, cacheTimeout: -1 });
const host = new Wallet(process.env.HOST1_KEY, provider);
const at = (name, address) =>
  new Contract(address, JSON.parse(readFileSync(`artifacts/contracts/${name}.sol/${name}.json`)).abi, host);
const identity = at('IdentityRegistry', dep.IDENTITY_REGISTRY_ADDR);
const revocation = at('RevocationList', dep.REVOCATION_LIST_ADDR);
const policy = at('PolicyContract', dep.POLICY_CONTRACT_ADDR);
const evidence = at('EvidenceLog', dep.EVIDENCE_LOG_ADDR);
const FREE = { gasPrice: 0, type: 0 };
const send = async (tx) => assert.equal((await (await tx).wait()).status, 1);
const reverts = (promise, name) => assert.rejects(promise, (e) => e.revert?.name === name);

test('proxy: only Server certificates get in', async () => {
  assert.equal((await call(cert('host1'), PING)).statusCode, 200);
  assert.equal((await call(cert('backend'), PING)).statusCode, 403);
  assert.notEqual((await call(cert(), PING)).statusCode, 200);
});

test('login data: identity, key and empty arrays', async () => {
  const [found, who] = await identity.getIdentity(b32('u-mgr'));
  assert.equal(found, true);
  assert.equal(who.pubKeyX, JSON.parse(readFileSync('keys/public.json'))['u-mgr'].x);
  assert.equal(who.warehouseIds.length, 0);
});

test('revocation is visible and reversible', async () => {
  const id = b32('u-hcm');
  await send(revocation.setRevoked(id, true, FREE));
  assert.equal(await revocation.isRevoked(id), true);
  await send(revocation.setRevoked(id, false, FREE));
  assert.equal(await revocation.isRevoked(id), false);
});

test('policy: bundle hash, toggle, stale version', async () => {
  const before = await policy.getState();
  assert.equal(before.hash_, '0x' + createHash('sha256').update(readFileSync('spec/policy-bundle-v7.json')).digest('hex'));
  const rule = b32('abac.site-scope');
  await send(policy.setRuleEnabled(rule, false, before.v, FREE));
  await reverts(policy.setRuleEnabled.staticCall(rule, true, before.v), 'VersionConflict');
  await send(policy.setRuleEnabled(rule, true, before.v + 1n, FREE));
  assert.equal((await policy.getState()).v, before.v + 2n);
});

test('evidence: anchor, inclusion proof, fork refused', async () => {
  const records = chain([1, 2, 3].map((i) => ({ evidence_id: `it-${i}`, host_id: 'host-1' })));
  const hashes = records.map((r) => r.hash);
  const args = ['0x' + ZERO, '0x' + hashes.at(-1), '0x' + merkleRoot(hashes), 3];
  await send(evidence.anchor(...args, FREE));
  for (let i = 0; i < 3; i++) {
    const proof = merkleProof(hashes, i).map((p) => '0x' + p);
    assert.equal(await evidence.verifyInclusion(0, '0x' + hashes[i], i, proof), true);
  }
  await reverts(evidence.anchor.staticCall('0x' + ZERO, '0x' + '1'.repeat(64), '0x' + '2'.repeat(64), 1), 'ChainBroken');
});
