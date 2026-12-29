import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chain, verifyChain, merkleRoot, merkleProof, verifyProof, canonical, ZERO } from '../../lib/evidence.mjs';

const make = (n) => Array.from({ length: n }, (_, i) => ({
  evidence_id: `ev-${i}`, timestamp: '2026-12-25T00:00:00.000Z', host_id: 'host-1', subject: '3e0f1a7c9b2d4e68',
  device: '7a91c4d2e5f60b13', resource: '/api/inventory', action: 'LIST', decision: 'ALLOW',
  policy_version: 7, request_hash: ZERO,
}));

test('intact chain verifies', () => assert.deepEqual(verifyChain(chain(make(5))), { ok: true, checked: 5, issues: [] }));
test('edited record is detected', () => {
  const c = chain(make(5)); c[2].decision = 'DENY';
  assert.equal(verifyChain(c).ok, false);
});
test('deleted and reordered records are detected', () => {
  const c = chain(make(5));
  assert.equal(verifyChain([c[0], c[2], c[3]]).ok, false);
  assert.equal(verifyChain([c[1], c[0]]).ok, false);
});
test('status and block do not change the hash', () => {
  const [r] = chain(make(1));
  assert.equal(canonical(r), canonical({ ...r, status: 'anchored', block: 12 }));
});
test('ambiguous encodings are rejected', () => {
  for (const bad of ['Đà Nẵng', 'a<b', null, 1.5]) assert.throws(() => canonical({ x: bad }), TypeError);
});
test('merkle proofs for every index, batch sizes 1..65', () => {
  for (let n = 1; n <= 65; n++) {
    const h = chain(make(n)).map((r) => r.hash);
    const root = merkleRoot(h);
    for (let i = 0; i < n; i++) {
      const p = merkleProof(h, i);
      assert.ok(verifyProof(h[i], i, n, p, root), `n=${n} i=${i}`);
      assert.ok(!verifyProof(ZERO, i, n, p, root));
      if (n > 1) assert.ok(!verifyProof(h[i], (i + 1) % n, n, p, root), `wrong index n=${n} i=${i}`);
    }
  }
});
test('empty batch is refused', () => assert.throws(() => merkleRoot([]), RangeError));
