// Generates an RSA key pair for signing client assertions (private_key_jwt).
// Practice only: in the real platform the private key lives in AWS KMS and never touches disk.
// Usage: npm run keys:generate
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.env.SMART_KEY_DIR ?? 'keys';
const privPath = join(dir, 'private.pem');
const pubPath = join(dir, 'public.pem');

if (existsSync(privPath) && !process.argv.includes('--force')) {
  console.log(`Key already exists at ${privPath}. Use --force to replace it.`);
  process.exit(0);
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

mkdirSync(dir, { recursive: true });
writeFileSync(privPath, privateKey, { mode: 0o600 });
writeFileSync(pubPath, publicKey);
console.log(`Wrote ${privPath} (keep secret, git-ignored) and ${pubPath}`);
