import { ethers, network } from 'hardhat';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const b32 = (s: string) => ethers.encodeBytes32String(s);
const ORG_TYPE: Record<string, number> = { internal: 0, external: 1 };
const SCOPE: Record<string, number> = { global: 0, site: 1, org: 2 };

async function main() {
  const [admin] = await ethers.getSigners();
  const hosts = [process.env.HOST1_ADDRESS, process.env.HOST2_ADDRESS];
  if (hosts.some((h) => !h || !ethers.isAddress(h))) throw new Error('set HOST1_ADDRESS and HOST2_ADDRESS');
  if (hosts.some((h) => h!.toLowerCase() === admin.address.toLowerCase())) throw new Error('Host keys must differ from the admin key');

  const outFile = `${process.env.LIDAN_STATE_DIR || '.'}/deployments-${network.name}.json`;
  if (existsSync(outFile)) {
    const old = JSON.parse(readFileSync(outFile).toString());
    if ((await ethers.provider.getCode(old.POLICY_CONTRACT_ADDR)) !== '0x') {
      throw new Error(`${outFile} already points to live contracts; move it away to deploy a new set`);
    }
  }
  // Fail before the first transaction if a login key is missing.
  const keys = JSON.parse(readFileSync(process.env.IDENTITY_PUBKEYS_FILE || 'keys/public.json').toString());
  const users = JSON.parse(readFileSync('config/identities.json').toString());
  const missing = users.filter((u: { id: string }) => !keys[u.id]?.x || !keys[u.id]?.y);
  if (missing.length) throw new Error(`no public key for: ${missing.map((u: { id: string }) => u.id).join(', ')}`);

  const raw = readFileSync('spec/policy-bundle-v7.json');
  const bundle = JSON.parse(raw.toString());
  const bundleHash = '0x' + createHash('sha256').update(raw).digest('hex');

  const deploy = async (name: string, ...args: unknown[]) => {
    const c = await (await ethers.getContractFactory(name)).deploy(...args);
    await c.waitForDeployment();
    return c as any;
  };
  const identity = await deploy('IdentityRegistry', admin.address);
  const revocation = await deploy('RevocationList', admin.address);
  const policy = await deploy('PolicyContract', admin.address, bundle.policyVersion, bundleHash,
    bundle.rules.map((r: { id: string }) => b32(r.id)));
  const evidence = await deploy('EvidenceLog', admin.address);

  const OPERATOR = ethers.id('OPERATOR');
  for (const [i, host] of hosts.entries()) {
    await (await revocation.setRole(OPERATOR, host, true)).wait();
    await (await policy.setRole(OPERATOR, host, true)).wait();
    await (await evidence.bindHost(host, b32(`host-${i + 1}`))).wait();
  }

  for (const u of users) {
    await (await identity.setIdentity(b32(u.id), {
      pubKeyX: keys[u.id].x, pubKeyY: keys[u.id].y,
      role: b32(u.role), department: b32(u.department), org: b32(u.org),
      orgType: ORG_TYPE[u.orgType], scope: SCOPE[u.scope], clearance: u.clearance,
      approvalLimitUSD: u.approvalLimitUSD, onCall: u.onCall,
      warehouseIds: u.warehouseIds.map(b32), certifications: u.certifications.map(b32),
    })).wait();
  }

  const out = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    policyVersion: bundle.policyVersion,
    bundleHash,
    IDENTITY_REGISTRY_ADDR: await identity.getAddress(),
    POLICY_CONTRACT_ADDR: await policy.getAddress(),
    EVIDENCE_LOG_ADDR: await evidence.getAddress(),
    REVOCATION_LIST_ADDR: await revocation.getAddress(),
  };
  writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n');
  console.log(out);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
