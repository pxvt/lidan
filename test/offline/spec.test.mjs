import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPublicKey, verify } from 'node:crypto';
import { decide } from '../../lib/policy.mjs';

const load = (f) => JSON.parse(readFileSync(new URL(`../../spec/${f}`, import.meta.url)));
const conf = load('conformance.json');
const bundle = load('policy-bundle-v7.json');
const sig = load('signature-vectors.json');

for (const c of conf.cases) {
  test(`conformance ${c.id}: ${c.name}`, () => {
    const got = decide(bundle, {
      subject: conf.subjects[c.subject], resource: c.resource,
      env: { ...conf.defaultEnv, ...c.env }, action: c.action,
    }, c.disabledRules);
    const { policyVersion, ...want } = c.expect;
    assert.deepEqual({ ...got, maskFields: got.maskFields.sort() }, { ...want, maskFields: [...want.maskFields].sort() });
  });
}

const key = createPublicKey({ key: sig.publicKeyJwk, format: 'jwk' });
for (const [i, v] of sig.vectors.entries()) {
  if (typeof v.valid !== 'boolean') continue;
  test(`signature vector ${i}: ${v.name}`, () => {
    const s = Buffer.from(v.signatureHex, 'hex');
    const ok = s.length === 64 && verify('sha256', Buffer.from(v.message), { key, dsaEncoding: 'ieee-p1363' }, s);
    assert.equal(ok, v.valid);
  });
}

test('every rule id and identity string fits bytes32', () => {
  const s = Object.values(conf.subjects).flatMap((u) => [u.id, u.role, u.department, u.org, ...u.warehouseIds, ...u.certifications]);
  for (const x of [...s, ...bundle.rules.map((r) => r.id)]) assert.ok(Buffer.byteLength(x) <= 31, x);
});

test('policy version matches', () => assert.equal(bundle.policyVersion, conf.policyVersion));
