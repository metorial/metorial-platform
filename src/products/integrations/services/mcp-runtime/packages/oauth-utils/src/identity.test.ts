import * as jose from 'jose';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

let { axiosGet, assertUrlAllowed } = vi.hoisted(() => ({
  axiosGet: vi.fn(),
  assertUrlAllowed: vi.fn()
}));

vi.mock('axios', () => ({
  default: {
    defaults: { headers: { common: {} } },
    get: axiosGet
  }
}));

vi.mock('@mtsrc/mcp-runtime-network', () => ({
  getAxiosEgressOptions: () => ({}),
  assertUrlAllowedByEgressPolicy: assertUrlAllowed
}));

import {
  decodeJwtClaims,
  identityFromClaims,
  resolveIdTokenIdentity,
  resolveOAuthIdentity,
  sanitizeRawProfile
} from './identity';

let egress = { tenantId: 'tenant' };
let jwksUri = 'https://idp.test/.well-known/jwks.json';

let signingKey: CryptoKey;
let otherKey: CryptoKey;
let publicJwk: jose.JWK;

let sign = async (claims: Record<string, unknown>, key = signingKey) =>
  await new jose.SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: 'key-1' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(key);

let unsigned = (claims: Record<string, unknown>) =>
  [
    Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url'),
    Buffer.from(JSON.stringify(claims)).toString('base64url'),
    ''
  ].join('.');

beforeAll(async () => {
  let pair = await jose.generateKeyPair('RS256', { extractable: true });
  signingKey = pair.privateKey;
  publicJwk = { ...(await jose.exportJWK(pair.publicKey)), kid: 'key-1', alg: 'RS256' };

  otherKey = (await jose.generateKeyPair('RS256')).privateKey;
});

beforeEach(() => {
  vi.clearAllMocks();
  axiosGet.mockResolvedValue({ data: { keys: [publicJwk] } });
});

describe('resolveOAuthIdentity', () => {
  it('prefers the userinfo response', async () => {
    let identity = await resolveOAuthIdentity({
      userInfo: { sub: 'user-1', name: 'Ada', email: 'ada@example.com' },
      idToken: await sign({ sub: 'other' }),
      accessToken: await sign({ sub: 'third' }),
      egress
    });

    expect(identity).toMatchObject({
      source: 'userinfo',
      sub: 'user-1',
      name: 'Ada',
      email: 'ada@example.com'
    });
  });

  it('accepts userinfo ids under id or user_id', async () => {
    let identity = await resolveOAuthIdentity({ userInfo: { id: 42 }, egress });

    expect(identity).toMatchObject({ source: 'userinfo', sub: '42' });
  });

  it('falls back to the id_token when userinfo has no subject', async () => {
    let identity = await resolveOAuthIdentity({
      userInfo: { name: 'No Sub' },
      idToken: unsigned({
        sub: 'user-2',
        email: 'grace@example.com',
        name: 'Grace',
        picture: 'https://cdn.test/grace.png'
      }),
      egress
    });

    expect(identity).toMatchObject({
      source: 'id_token',
      sub: 'user-2',
      email: 'grace@example.com',
      name: 'Grace',
      imageUrl: 'https://cdn.test/grace.png'
    });
    expect(axiosGet).not.toHaveBeenCalled();
  });

  it('verifies the id_token signature when the provider has a jwks_uri', async () => {
    let identity = await resolveOAuthIdentity({
      idToken: await sign({ sub: 'user-3', email: 'linus@example.com' }),
      jwksUri,
      egress
    });

    expect(identity).toMatchObject({ source: 'id_token', sub: 'user-3' });
    expect(axiosGet).toHaveBeenCalledWith(jwksUri, expect.anything());
    expect(assertUrlAllowed).toHaveBeenCalledWith({ url: jwksUri, egressPolicy: undefined });
  });

  it('rejects an id_token with a bad signature and falls through to the access token', async () => {
    let identity = await resolveOAuthIdentity({
      idToken: await sign({ sub: 'forged' }, otherKey),
      accessToken: await sign({ sub: 'user-4' }),
      jwksUri,
      egress
    });

    expect(identity).toMatchObject({ source: 'access_token', sub: 'user-4' });
  });

  it('rejects an unsigned id_token when the provider has a jwks_uri', async () => {
    let identity = await resolveOAuthIdentity({
      idToken: unsigned({ sub: 'forged' }),
      jwksUri,
      egress
    });

    expect(identity).toBeNull();
  });

  it('ignores the id_token when the jwks lookup fails', async () => {
    axiosGet.mockRejectedValueOnce(new Error('network down'));

    let identity = await resolveOAuthIdentity({
      idToken: await sign({ sub: 'user-5' }),
      jwksUri,
      egress
    });

    expect(identity).toBeNull();
  });

  it('reads sub, email and name from a JWT access token', async () => {
    let identity = await resolveOAuthIdentity({
      accessToken: await sign({ sub: 'user-6', email: 'ken@example.com', scope: 'read' }),
      egress
    });

    expect(identity).toMatchObject({
      source: 'access_token',
      sub: 'user-6',
      email: 'ken@example.com',
      name: null,
      imageUrl: null
    });
  });

  it('returns null when nothing identifies the account', async () => {
    let identity = await resolveOAuthIdentity({
      userInfo: null,
      idToken: null,
      accessToken: 'opaque-access-token',
      egress
    });

    expect(identity).toBeNull();
  });

  it('treats an empty sub as no profile', async () => {
    let identity = await resolveOAuthIdentity({
      idToken: unsigned({ sub: '', email: 'empty@example.com' }),
      accessToken: await sign({ sub: '   ' }),
      egress
    });

    expect(identity).toBeNull();
  });

  it('does not read id or user_id from tokens', async () => {
    let identity = await resolveOAuthIdentity({
      accessToken: await sign({ user_id: 'user-7' }),
      egress
    });

    expect(identity).toBeNull();
  });
});

describe('resolveIdTokenIdentity for stored tokens', () => {
  let signWithKid = async (claims: Record<string, unknown>, kid: string) =>
    await new jose.SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid })
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(otherKey);

  it('reads the claims when the signing key has been rotated out', async () => {
    let identity = await resolveIdTokenIdentity({
      idToken: await signWithKid({ sub: 'user-6' }, 'retired-key'),
      jwksUri,
      egress,
      isStoredToken: true
    });

    expect(identity).toMatchObject({ source: 'id_token', sub: 'user-6' });
  });

  it('still rejects a bad signature from a published key', async () => {
    let identity = await resolveIdTokenIdentity({
      idToken: await sign({ sub: 'forged' }, otherKey),
      jwksUri,
      egress,
      isStoredToken: true
    });

    expect(identity).toBeNull();
  });

  it('throws when the jwks lookup fails so the caller can retry', async () => {
    axiosGet.mockRejectedValueOnce(new Error('network down'));

    await expect(
      resolveIdTokenIdentity({
        idToken: await sign({ sub: 'user-7' }),
        jwksUri,
        egress,
        isStoredToken: true
      })
    ).rejects.toThrow('network down');
  });

  it('ignores a rotated-out key for fresh tokens', async () => {
    let identity = await resolveIdTokenIdentity({
      idToken: await signWithKid({ sub: 'user-8' }, 'retired-key'),
      jwksUri,
      egress
    });

    expect(identity).toBeNull();
  });
});

describe('identityFromClaims', () => {
  it('drops non-http picture urls', () => {
    let identity = identityFromClaims(
      { sub: 'user', picture: 'javascript:alert(1)' },
      'id_token'
    );

    expect(identity?.imageUrl).toBeNull();
  });
});

describe('sanitizeRawProfile', () => {
  it('strips tokens and secret-looking values', async () => {
    let jwt = await sign({ sub: 'nested' });

    let raw = sanitizeRawProfile({
      sub: 'user',
      email: 'user@example.com',
      access_token: 'secret-1',
      refresh_token: 'secret-2',
      id_token: 'secret-3',
      client_secret: 'secret-4',
      api_key: 'secret-5',
      password: 'secret-6',
      nonce: 'n',
      at_hash: 'h',
      session_state: 's',
      embedded: jwt,
      groups: ['admins', jwt],
      org: { name: 'Acme', apiKey: 'secret-7', nested: { privateKey: 'secret-8', ok: true } },
      fn: () => 'x'
    });

    expect(raw).toEqual({
      sub: 'user',
      email: 'user@example.com',
      groups: ['admins'],
      org: { name: 'Acme', nested: { ok: true } }
    });
  });
});

describe('decodeJwtClaims', () => {
  it('returns null for opaque or malformed tokens', () => {
    expect(decodeJwtClaims('opaque')).toBeNull();
    expect(decodeJwtClaims('a.b.c')).toBeNull();
    expect(decodeJwtClaims(null)).toBeNull();
  });
});
