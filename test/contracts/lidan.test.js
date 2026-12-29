const { expect } = require('chai');
const { ethers } = require('hardhat');

const b32 = (s) => ethers.encodeBytes32String(s);
const h = (s) => ethers.id(s);
const OPERATOR = h('OPERATOR');

const deploy = async (name, ...args) => (await (await ethers.getContractFactory(name)).deploy(...args)).waitForDeployment();

describe('lidan contracts', () => {
  let admin, host, other;
  beforeEach(async () => { [admin, host, other] = await ethers.getSigners(); });

  it('IdentityRegistry: admin-only writes, empty arrays stay empty', async () => {
    const c = await deploy('IdentityRegistry', admin.address);
    const id = {
      pubKeyX: h('x'), pubKeyY: h('y'), role: b32('AUDITOR'), department: b32('compliance'), org: b32('FTES'),
      orgType: 0, scope: 0, clearance: 3, approvalLimitUSD: 0, onCall: false, warehouseIds: [], certifications: [],
    };
    await expect(c.connect(host).setIdentity(b32('u-auditor'), id)).to.be.revertedWithCustomError(c, 'Unauthorized');
    await expect(c.setIdentity(b32('u-auditor'), { ...id, clearance: 4 })).to.be.revertedWithCustomError(c, 'InvalidIdentity');
    await c.setIdentity(b32('u-auditor'), id);
    await c.setIdentity(b32('u-auditor'), id);
    const [found, data] = await c.getIdentity(b32('u-auditor'));
    expect(found).to.equal(true);
    expect(data.warehouseIds).to.have.length(0);
    expect(await c.userIds()).to.have.length(1);
    expect((await c.getIdentity(b32('nobody')))[0]).to.equal(false);
  });

  it('RevocationList: operator revokes and restores', async () => {
    const c = await deploy('RevocationList', admin.address);
    await expect(c.connect(host).setRevoked(b32('u-hcm'), true)).to.be.revertedWithCustomError(c, 'Unauthorized');
    await c.setRole(OPERATOR, host.address, true);
    await c.connect(host).setRevoked(b32('u-hcm'), true);
    expect(await c.isRevoked(b32('u-hcm'))).to.equal(true);
    await c.connect(host).setRevoked(b32('u-hcm'), false);
    expect(await c.isRevoked(b32('u-hcm'))).to.equal(false);
    await c.connect(host).revokeSession(h('jti'));
    expect(await c.isSessionRevoked(h('jti'))).to.equal(true);
  });

  it('PolicyContract: toggle bumps version, stale and unknown are refused', async () => {
    const rules = [b32('abac.site-scope'), b32('abac.approval-limit')];
    const c = await deploy('PolicyContract', admin.address, 7, h('bundle'), rules);
    await c.setRole(OPERATOR, host.address, true);
    await c.connect(host).setRuleEnabled(rules[0], false, 7);
    const s = await c.getState();
    expect(s.v).to.equal(8n);
    expect([...s.flags]).to.deep.equal([false, true]);
    await expect(c.connect(host).setRuleEnabled(rules[1], false, 7)).to.be.revertedWithCustomError(c, 'VersionConflict');
    await expect(c.connect(host).setRuleEnabled(b32('nope'), false, 8)).to.be.revertedWithCustomError(c, 'UnknownRule');
    await expect(c.connect(host).publishBundle(h('evil'), rules, 8)).to.be.revertedWithCustomError(c, 'Unauthorized');
    await c.publishBundle(h('next'), [rules[1]], 8);
    expect((await c.getState()).ids).to.have.length(1);
  });

  describe('EvidenceLog', () => {
    let log, lib;
    before(async () => { lib = await import('../../lib/evidence.mjs'); });
    beforeEach(async () => {
      log = await deploy('EvidenceLog', admin.address);
      await log.bindHost(host.address, b32('host-1'));
    });
    const batch = (prefix, n, prev) => lib.chain(Array.from({ length: n }, (_, i) => ({ evidence_id: `${prefix}-${i}` })), prev);
    const args = (records) => {
      const hashes = records.map((r) => r.hash);
      return ['0x' + records[0].prev_hash, '0x' + hashes.at(-1), '0x' + lib.merkleRoot(hashes), hashes.length];
    };

    it('keeps one chain per host, tolerates retries and key rotation', async () => {
      await expect(log.connect(other).anchor(...args(batch('a', 2)))).to.be.revertedWithCustomError(log, 'UnknownHost');
      const first = batch('a', 3);
      await log.connect(host).anchor(...args(first));
      await log.connect(host).anchor(...args(first)); // retry
      expect(await log.batchCount()).to.equal(1n);
      await expect(log.connect(host).anchor(...args(batch('fork', 1)))).to.be.revertedWithCustomError(log, 'ChainBroken');
      await log.bindHost(host.address, ethers.ZeroHash);
      await log.bindHost(other.address, b32('host-1'));
      await log.connect(other).anchor(...args(batch('b', 2, first.at(-1).hash)));
      expect(await log.batchCount()).to.equal(2n);
    });

    it('verifies the same proofs as the JS library', async () => {
      let prev = lib.ZERO;
      for (let n = 1; n <= 9; n++) {
        const records = batch(`n${n}`, n, prev);
        const hashes = records.map((r) => r.hash);
        await log.connect(host).anchor(...args(records));
        for (let i = 0; i < n; i++) {
          const proof = lib.merkleProof(hashes, i).map((p) => '0x' + p);
          expect(await log.verifyInclusion(n - 1, '0x' + hashes[i], i, proof)).to.equal(true);
          expect(await log.verifyInclusion(n - 1, ethers.ZeroHash, i, proof)).to.equal(false);
        }
        prev = hashes.at(-1);
      }
    });
  });
});
