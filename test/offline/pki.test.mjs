import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'pki-'));
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, ...env } });
const ssl = (...a) => run('openssl', a);
const ca = join(dir, 'root.crt');
ssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'root.key'), '-out', ca, '-days', '90', '-subj', '/CN=test-ca');

// Stand-in for `step`: signs with openssl. It tests our script, not step-ca.
writeFileSync(join(dir, 'step'), `#!/usr/bin/env bash
set -e
[ "$1 $2" = "ca certificate" ] || exit 9
name=$3; crt=$4; key=$5; shift 5; san=""
while [ $# -gt 0 ]; do [ "$1" = --san ] && san="$san,DNS:$2"; shift; done
openssl req -newkey rsa:2048 -nodes -keyout "$key" -out "$crt.csr" -subj "/CN=$name" 2>/dev/null
openssl x509 -req -in "$crt.csr" -CA ${ca} -CAkey ${join(dir, 'root.key')} -CAcreateserial -days 30 -out "$crt" -extfile <(echo "subjectAltName=\${san#,}") 2>/dev/null
`);
chmodSync(join(dir, 'step'), 0o755);
const env = { PATH: `${dir}:${process.env.PATH}`, PKI_OUT: join(dir, 'out'), CA_ROOT: ca, PKI_PASSWORD_FILE: '/dev/null' };
const issue = (n) => run('bash', ['pki/scripts/issue.sh', n], env);
const check = (...a) => run('bash', ['pki/scripts/check.sh', ...a]);
const host1 = join(dir, 'out/host1.lab.local');

test('issue writes the three files with a private key mode of 600', () => {
  assert.match(issue('host1.lab.local'), /^ok /m);
  assert.equal(statSync(join(host1, 'tls.key')).mode & 0o777, 0o600);
});
test('issue refuses names outside lab.local', () => {
  for (const n of ['host1', 'evil.example.com', '../x.lab.local']) assert.throws(() => issue(n));
});
test('check rejects wrong name, near expiry and a foreign key', () => {
  assert.throws(() => check(host1, 'host2.lab.local'));
  assert.throws(() => check(host1, 'host1.lab.local', '31'));
  issue('host2.lab.local');
  copyFileSync(join(dir, 'out/host2.lab.local/tls.key'), join(host1, 'tls.key'));
  assert.throws(() => check(host1, 'host1.lab.local'));
});
test('firewall files open only the documented ports and never flush Docker', () => {
  const ports = (f) => {
    const t = readFileSync(`pki/firewall/${f}.nft`, 'utf8');
    assert.doesNotMatch(t, /flush ruleset/);
    assert.match(t, /ct status dnat drop/);
    return [...t.matchAll(/(?:dport|proto-dst) (\d+) accept/g)].map((m) => +m[1]).sort((a, b) => a - b);
  };
  assert.deepEqual(ports('host'), [22, 68, 6379, 8443]);
  assert.deepEqual(ports('backend'), [22, 68, 8443]);
  assert.deepEqual(ports('blockchain'), [22, 68, 8545, 9000]);
});
