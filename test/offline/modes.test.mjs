import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = join(mkdtempSync(join(tmpdir(), 'dev-')), 'certs');
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: 'pipe' });

test('dev certificates verify, and a second run keeps them', () => {
  run('sh', ['pki/scripts/dev-certs.sh', out]);
  for (const [dir, file, name] of [['gonna', 'host', 'gonna'], ['redis', 'redis', 'redis'], ['host1', 'tls', 'host1.lab.local'],
    ['frontend', 'tls', 'app1.lab.local'], ['backend', 'backend', 'backend'], ['blockchain', 'tls', 'rpc-proxy']]) {
    run('openssl', ['verify', '-CAfile', join(out, dir, 'ca.crt'), join(out, dir, `${file}.crt`)]);
    assert.match(run('openssl', ['x509', '-in', join(out, dir, `${file}.crt`), '-noout', '-checkhost', name]), /does match/);
  }
  assert.equal(run('sh', ['pki/scripts/dev-certs.sh', out]), '');
});
test('online mode has no blockchain service', () => {
  const s = readFileSync('compose.online.yaml', 'utf8');
  assert.doesNotMatch(s, /besu|validator\d|rpc-proxy/i);
  assert.match(s, /CHAIN_MODE: dev/);
});
