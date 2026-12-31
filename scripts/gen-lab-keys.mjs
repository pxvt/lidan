// Lab-only P-256 login keys. keys/ is git-ignored; never use these outside the lab.
import { generateKeyPairSync } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

if (existsSync('keys/public.json')) throw new Error('keys/public.json exists; remove keys/ to regenerate');
mkdirSync('keys', { recursive: true, mode: 0o700 });
const pub = {};
for (const { id } of JSON.parse(readFileSync('config/identities.json'))) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y } = publicKey.export({ format: 'jwk' });
  const hex = (v) => '0x' + Buffer.from(v, 'base64url').toString('hex');
  pub[id] = { x: hex(x), y: hex(y) };
  writeFileSync(`keys/${id}.jwk.json`, JSON.stringify(privateKey.export({ format: 'jwk' })), { mode: 0o600 });
}
writeFileSync('keys/public.json', JSON.stringify(pub, null, 2));
console.log(`wrote ${Object.keys(pub).length} key pairs to keys/`);
