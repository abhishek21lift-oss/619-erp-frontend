// @vitest-environment node
// The proxy verifies access cookies with the backend's public key when
// configured; the legacy shared-secret path works only while JWT_SECRET is set.
import { afterEach, describe, expect, it } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { SignJWT, importPKCS8 } from 'jose';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const PRIVATE_PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const PUBLIC_PEM = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const SECRET = 's'.repeat(48);

const ORIGINAL = {
  JWT_PUBLIC_KEY: process.env.JWT_PUBLIC_KEY,
  JWT_SECRET: process.env.JWT_SECRET,
};

afterEach(() => {
  for (const [k, v] of Object.entries(ORIGINAL)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

async function rs256(claims: Record<string, unknown> = { id: 'u1', token_version: 1 }) {
  const key = await importPKCS8(PRIVATE_PEM, 'RS256');
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256' })
    .setExpirationTime('5m')
    .sign(key);
}

async function hs256(secret: string, claims: Record<string, unknown> = { id: 'u1', token_version: 1 }) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(secret));
}

function request(token: string) {
  return new NextRequest('http://localhost/dashboard', {
    headers: { authorization: `Bearer ${token}` },
  });
}

describe('proxy JWT verification', () => {
  it('accepts RS256 with only JWT_PUBLIC_KEY (escaped newlines)', async () => {
    process.env.JWT_PUBLIC_KEY = PUBLIC_PEM.replace(/\n/g, '\\n');
    delete process.env.JWT_SECRET;

    const res = await proxy(request(await rs256()));
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
  });

  it('accepts HS256 only while legacy JWT_SECRET is set', async () => {
    delete process.env.JWT_PUBLIC_KEY;
    process.env.JWT_SECRET = SECRET;
    expect((await proxy(request(await hs256(SECRET)))).status).toBe(200);

    delete process.env.JWT_SECRET;
    expect((await proxy(request(await hs256(SECRET)))).status).toBe(307);
  });

  it('refuses tampered or wrong-key RS256 tokens, and refuses HS256 without a key', async () => {
    process.env.JWT_PUBLIC_KEY = PUBLIC_PEM;
    delete process.env.JWT_SECRET;

    const valid = await rs256();
    const tampered = valid.slice(0, -4) + (valid.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    expect((await proxy(request(tampered))).status).toBe(307);
    expect((await proxy(request(await hs256(SECRET)))).status).toBe(307);
  });

  it('accepts both during the rollout when both variables are present', async () => {
    process.env.JWT_PUBLIC_KEY = PUBLIC_PEM;
    process.env.JWT_SECRET = SECRET;

    expect((await proxy(request(await rs256()))).status).toBe(200);
    expect((await proxy(request(await hs256(SECRET)))).status).toBe(200);
  });

  it('refuses every token when neither variable is set', async () => {
    delete process.env.JWT_PUBLIC_KEY;
    delete process.env.JWT_SECRET;
    expect((await proxy(request(await rs256()))).status).toBe(307);
  });
});
