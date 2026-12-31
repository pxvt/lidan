import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'lidan-'));
const addr = '0x' + 'a'.repeat(40);
const dep = {
  chainId: 424242, bundleHash: '0x' + 'b'.repeat(64), IDENTITY_REGISTRY_ADDR: addr,
  POLICY_CONTRACT_ADDR: addr, EVIDENCE_LOG_ADDR: addr, REVOCATION_LIST_ADDR: addr,
};
const hostEnv = (d, id) => {
  const f = join(dir, 'd.json');
  writeFileSync(f, JSON.stringify(d));
  return execFileSync('node', ['scripts/host-env.mjs', f, id], { encoding: 'utf8', stdio: 'pipe' });
};

test('host.env has the GBUILD variable names', () => {
  const out = hostEnv(dep, 'host-2');
  for (const k of ['HOST_ID=host-2', 'CHAIN_RPC=', `REVOCATION_LIST_ADDR=${addr}`, 'DECISION_CACHE_TTL=30s']) assert.ok(out.includes(k), k);
});
test('host.env refuses a bad address or host id', () => {
  assert.throws(() => hostEnv({ ...dep, EVIDENCE_LOG_ADDR: '0x1' }, 'host-1'));
  assert.throws(() => hostEnv(dep, 'host-9'));
});

// abigen is replaced by a stub: this checks download layout and file names only.
test('bindings.sh unpacks the release layout', () => {
  mkdirSync(join(dir, 'build/abi'), { recursive: true });
  mkdirSync(join(dir, 'bin'));
  for (const n of ['IdentityRegistry', 'PolicyContract', 'EvidenceLog', 'RevocationList']) {
    writeFileSync(join(dir, `build/abi/${n}.abi`), '[]');
    writeFileSync(join(dir, `build/abi/${n}.bin`), '00');
  }
  execFileSync('tar', ['-czf', 'abi.tgz', 'build'], { cwd: dir });
  writeFileSync(join(dir, 'bin/abigen'), '#!/bin/sh\nwhile [ $# -gt 0 ]; do [ "$1" = --out ] && : > "$2"; [ "$1" = --abi ] && { test -f "$2" || exit 1; }; shift; done\n');
  chmodSync(join(dir, 'bin/abigen'), 0o755);
  execFileSync('bash', ['integration/host/bindings.sh'], {
    env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, ABI_TGZ: join(dir, 'abi.tgz'),
      DEPS_FILE: resolve('integration/host/deps.env'), OUT: join(dir, 'out') },
  });
  for (const f of ['identity_registry', 'policy_contract', 'evidence_log', 'revocation_list']) assert.ok(existsSync(join(dir, 'out', `${f}.go`)), f);
});
