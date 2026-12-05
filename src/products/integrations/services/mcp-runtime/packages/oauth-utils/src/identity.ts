import axios from 'axios';
import * as jose from 'jose';
import {
  assertUrlAllowedByEgressPolicy,
  getAxiosEgressOptions,
  type EgressContext
} from '@mtsrc/mcp-runtime-network';

let JWKS_TIMEOUT_MS = 5000;
let ID_TOKEN_CLOCK_TOLERANCE_SECONDS = 300;
let MAX_RAW_PROFILE_DEPTH = 6;
let SECRET_KEY_PATTERN =
  /token|secret|password|passwd|credential|api[_-]?key|private[_-]?key|session|cookie|nonce|^(at|c|s)_hash$/i;
let JWT_LIKE_PATTERN = /^[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*$/;

export type OAuthIdentitySource = 'userinfo' | 'id_token' | 'access_token';

export interface OAuthIdentity {
  source: OAuthIdentitySource;
  sub: string;
  name: string | null;
  email: string | null;
  imageUrl: string | null;
  rawProfile: Record<string, unknown>;
}

let isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value == 'object' && value !== null && !Array.isArray(value);

let sanitizeValue = (value: unknown, depth: number): unknown => {
  if (depth > MAX_RAW_PROFILE_DEPTH) return undefined;
  if (typeof value == 'string') return JWT_LIKE_PATTERN.test(value) ? undefined : value;

  if (Array.isArray(value)) {
    return value
      .map(item => sanitizeValue(item, depth + 1))
      .filter(item => item !== undefined);
  }

  if (isPlainObject(value)) {
    let result: Record<string, unknown> = {};

    for (let [key, child] of Object.entries(value)) {
      if (SECRET_KEY_PATTERN.test(key)) continue;

      let sanitized = sanitizeValue(child, depth + 1);
      if (sanitized !== undefined) result[key] = sanitized;
    }

    return result;
  }

  if (typeof value == 'number' || typeof value == 'boolean' || value === null) return value;

  return undefined;
};

export let sanitizeRawProfile = (raw: Record<string, unknown>) =>
  (sanitizeValue(raw, 0) ?? {}) as Record<string, unknown>;

let readString = (value: unknown) =>
  typeof value == 'string' && value.trim().length > 0 ? value.trim() : null;

let readSub = (claims: Record<string, unknown>, source: OAuthIdentitySource) => {
  let sub = source == 'userinfo' ? (claims.sub ?? claims.id ?? claims.user_id) : claims.sub;
  if (typeof sub == 'number' && Number.isFinite(sub)) return String(sub);
  return readString(sub);
};

let readImageUrl = (claims: Record<string, unknown>) => {
  let value = readString(claims.picture) ?? readString(claims.avatar_url);
  if (!value) return null;

  try {
    let url = new URL(value);
    return url.protocol == 'https:' || url.protocol == 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
};

export let identityFromClaims = (
  claims: Record<string, unknown> | null | undefined,
  source: OAuthIdentitySource
): OAuthIdentity | null => {
  if (!isPlainObject(claims)) return null;

  let sub = readSub(claims, source);
  if (!sub) return null;

  return {
    source,
    sub,
    name: readString(claims.name) ?? readString(claims.preferred_username),
    email: readString(claims.email),
    imageUrl: readImageUrl(claims),
    rawProfile: sanitizeRawProfile(claims)
  };
};

export let decodeJwtClaims = (token: string | null | undefined) => {
  if (!token || token.split('.').length != 3) return null;

  try {
    return jose.decodeJwt(token) as Record<string, unknown>;
  } catch {
    return null;
  }
};

let fetchJwks = async (d: { jwksUri: string; egress: EgressContext }) => {
  await assertUrlAllowedByEgressPolicy({
    url: d.jwksUri,
    egressPolicy: d.egress.egressPolicy
  });

  let response = await axios.get(d.jwksUri, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Metorial (https://metorial.com)'
    },
    maxRedirects: 5,
    timeout: JWKS_TIMEOUT_MS,
    ...getAxiosEgressOptions(d.jwksUri, d.egress)
  });

  return jose.createLocalJWKSet(response.data as jose.JSONWebKeySet);
};

export let verifyJwtClaims = async (d: {
  token: string;
  jwksUri: string;
  egress: EgressContext;
  currentDate?: Date;
}) => {
  let jwks = await fetchJwks(d);

  let { payload } = await jose.jwtVerify(d.token, jwks, {
    clockTolerance: ID_TOKEN_CLOCK_TOLERANCE_SECONDS,
    currentDate: d.currentDate
  });

  return payload as Record<string, unknown>;
};

// The id_token arrives directly from the token endpoint over TLS, so its claims are trusted for
// identification even when the provider publishes no jwks_uri to verify the signature against.
export let resolveIdTokenIdentity = async (d: {
  idToken?: string | null;
  jwksUri?: string | null;
  egress: EgressContext;
  currentDate?: Date;
  // For id_tokens stored at issuance: providers rotate their signing keys, so a key that is no
  // longer published falls back to the TLS-trusted claims, and a JWKS fetch failure is thrown
  // for the caller to retry instead of being taken as "no identity".
  isStoredToken?: boolean;
}) => {
  if (!d.idToken) return null;

  if (d.jwksUri) {
    try {
      let claims = await verifyJwtClaims({
        token: d.idToken,
        jwksUri: d.jwksUri,
        egress: d.egress,
        currentDate: d.currentDate
      });

      return identityFromClaims(claims, 'id_token');
    } catch (error) {
      if (!d.isStoredToken) return null;
      if (error instanceof jose.errors.JWKSNoMatchingKey) {
        return identityFromClaims(decodeJwtClaims(d.idToken), 'id_token');
      }
      if (error instanceof jose.errors.JOSEError) return null;

      throw error;
    }
  }

  return identityFromClaims(decodeJwtClaims(d.idToken), 'id_token');
};

export let resolveOAuthIdentity = async (d: {
  userInfo?: Record<string, unknown> | null;
  idToken?: string | null;
  accessToken?: string | null;
  jwksUri?: string | null;
  egress: EgressContext;
}): Promise<OAuthIdentity | null> => {
  let fromUserInfo = identityFromClaims(d.userInfo, 'userinfo');
  if (fromUserInfo) return fromUserInfo;

  let fromIdToken = await resolveIdTokenIdentity(d);
  if (fromIdToken) return fromIdToken;

  return identityFromClaims(decodeJwtClaims(d.accessToken), 'access_token');
};
