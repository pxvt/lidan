// Usage: node scripts/release.mjs v1.0.0   (after `hardhat compile`)
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const version = process.argv[2];
if (!/^v\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error('version must look like v1.0.0');
rmSync('build', { recursive: true, force: true });
mkdirSync('build/abi', { recursive: true });
for (const name of ['IdentityRegistry', 'PolicyContract', 'EvidenceLog', 'RevocationList']) {
  const a = JSON.parse(readFileSync(`artifacts/contracts/${name}.sol/${name}.json`));
  writeFileSync(`build/abi/${name}.abi`, JSON.stringify(a.abi));
  writeFileSync(`build/abi/${name}.bin`, a.bytecode.replace(/^0x/, ''));
}
execFileSync('tar', ['-czf', `abi-${version}.tgz`, 'build/abi']);
console.log(`abi-${version}.tgz`);
