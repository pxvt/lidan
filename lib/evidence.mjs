// Reference implementation of the evidence format (proposal; reconcile with the Host appendix).
import { createHash } from 'node:crypto';

export const ZERO = '0'.repeat(64);
const sha = (...parts) => {
  const h = createHash('sha256');
  parts.forEach((p) => h.update(p));
  return h.digest();
};
const UNHASHED = new Set(['hash', 'signature', 'status', 'block']);

/** Sorted keys, printable ASCII strings and safe integers only, so Go and JS agree byte for byte. */
export function canonical(record) {
  const keys = Object.keys(record).filter((k) => !UNHASHED.has(k)).sort();
  return '{' + keys.map((k) => {
    const v = record[k];
    const ok = (typeof v === 'string' && /^[\x20-\x7e]*$/.test(v) && !/[<>&]/.test(v)) || Number.isSafeInteger(v);
    if (!ok) throw new TypeError(`unsupported value in field ${k}`);
    return `${JSON.stringify(k)}:${JSON.stringify(v)}`;
  }).join(',') + '}';
}

export const recordHash = (r) => sha(canonical(r)).toString('hex');

export function chain(records, prev = ZERO) {
  return records.map((r) => {
    const linked = { ...r, prev_hash: prev };
    prev = recordHash(linked);
    return { ...linked, hash: prev };
  });
}

/** Same shape as GET /api/evidence/verify. */
export function verifyChain(records, prev = ZERO) {
  const issues = [];
  for (const r of records) {
    if (r.prev_hash !== prev) issues.push(`${r.evidence_id}: broken link`);
    if (recordHash(r) !== r.hash) issues.push(`${r.evidence_id}: content changed`);
    prev = r.hash;
  }
  return { ok: issues.length === 0, checked: records.length, issues };
}

const leaf = (hex) => sha(Buffer.from([0]), Buffer.from(hex, 'hex'));
const node = (a, b) => sha(Buffer.from([1]), a, b);
const split = (n) => { let k = 1; while (k * 2 < n) k *= 2; return k; };

function tree(leaves) {
  if (leaves.length === 1) return leaves[0];
  const k = split(leaves.length);
  return node(tree(leaves.slice(0, k)), tree(leaves.slice(k)));
}
function path(i, leaves) {
  if (leaves.length === 1) return [];
  const k = split(leaves.length);
  return i < k
    ? [...path(i, leaves.slice(0, k)), tree(leaves.slice(k))]
    : [...path(i - k, leaves.slice(k)), tree(leaves.slice(0, k))];
}

export const merkleRoot = (hashes) => {
  if (!hashes.length) throw new RangeError('empty batch');
  return tree(hashes.map(leaf)).toString('hex');
};
export const merkleProof = (hashes, i) => path(i, hashes.map(leaf)).map((b) => b.toString('hex'));

export function verifyProof(hash, index, count, proof, root) {
  if (index < 0 || index >= count) return false;
  let fn = index, sn = count - 1, r = leaf(hash);
  for (const hex of proof) {
    if (sn === 0) return false;
    const p = Buffer.from(hex, 'hex');
    if (fn % 2 === 1 || fn === sn) {
      r = node(p, r);
      while (fn % 2 === 0 && fn !== 0) { fn >>= 1; sn >>= 1; }
    } else r = node(r, p);
    fn >>= 1; sn >>= 1;
  }
  return sn === 0 && r.toString('hex') === root;
}
