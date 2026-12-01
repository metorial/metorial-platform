import {
  expectAuthMatrix,
  expectError,
  expectOk,
  expectPresented,
  uniqueId,
  useOrganization
} from '@metorial/e2e';
import { describe, expect, it } from 'vitest';
import { crossTenantClients, gatewayPath } from './_shared';

describe('api-core ai-gateway: guardrails', () => {
  let org = useOrganization();
  let otherOrg = useOrganization();

  let api = () => org.clients.instance;

  let policy = {
    pii: { input: 'redact', output: 'flag', types: ['email', 'phone'] },
    blocked_terms: { input: 'block', terms: ['project falcon'] }
  };

  let presentedPolicy = {
    pii: { input: 'redact', output: 'flag', types: ['email', 'phone'] },
    secrets: null,
    blocked_terms: { input: 'block', output: null, terms: ['project falcon'] }
  };

  it('sets, replaces and clears the instance policy', async () => {
    let initial = expectOk(await api().get('/ai-gateway/config'));
    expect(initial.settings.guardrails).toBeNull();

    let set = expectOk(
      await api().patch('/ai-gateway/config', { settings: { guardrails: policy } })
    );
    expect(set.settings.guardrails).toEqual(presentedPolicy);

    let replaced = expectOk(
      await api().patch('/ai-gateway/config', {
        settings: { guardrails: { secrets: { input: 'block' } } }
      })
    );
    expect(replaced.settings.guardrails).toEqual({
      pii: null,
      secrets: { input: 'block', output: null },
      blocked_terms: null
    });

    let untouched = expectOk(
      await api().patch('/ai-gateway/config', {
        settings: { content_logging: { enabled: true } }
      })
    );
    expect(untouched.settings.guardrails).toEqual(replaced.settings.guardrails);

    let cleared = expectOk(
      await api().patch('/ai-gateway/config', { settings: { guardrails: null } })
    );
    expect(cleared.settings.guardrails).toBeNull();
  });

  it('rejects invalid policies', async () => {
    expectError(
      await api().patch('/ai-gateway/config', {
        settings: { guardrails: { blocked_terms: { input: 'redact', terms: ['falcon'] } } }
      }),
      400
    );
    expectError(
      await api().patch('/ai-gateway/config', {
        settings: { guardrails: { blocked_terms: { input: 'block', terms: ['  a  '] } } }
      }),
      400
    );
  });

  it("stores a token's own policy and returns to the instance policy with null", async () => {
    let token = expectOk(
      await api().post('/ai-gateway/tokens', { name: uniqueId('token'), guardrails: policy })
    );
    expect(token.guardrails).toEqual(presentedPolicy);

    let off = expectOk(
      await api().patch(`/ai-gateway/tokens/${token.id}`, { guardrails: {} })
    );
    expect(off.guardrails).toEqual({ pii: null, secrets: null, blocked_terms: null });

    let inherited = expectOk(
      await api().patch(`/ai-gateway/tokens/${token.id}`, { guardrails: null })
    );
    expect(inherited.guardrails).toBeNull();

    let plain = expectOk(await api().post('/ai-gateway/tokens', { name: uniqueId('token') }));
    expect(plain.guardrails).toBeNull();
  });

  describe('test endpoint', () => {
    it('authenticates for every credential', async () => {
      await expectAuthMatrix(
        crossTenantClients(org, otherOrg),
        (client, name) =>
          client.post(gatewayPath(org, name, '/guardrails/test'), { text: 'Hello' }),
        {
          none: 401,
          session: 200,
          management: 200,
          instance: 200,
          otherSession: 404,
          otherManagement: 404,
          otherInstance: 200
        }
      );
    });

    it('runs a given policy on a text', async () => {
      let result = expectOk(
        await api().post('/ai-gateway/guardrails/test', {
          text: 'Mail jane@example.com about Project Falcon',
          policy
        })
      );

      expectPresented(result, 'ai_gateway.guardrail_test');
      expect(result).toMatchObject({
        blocked: true,
        matches: [
          { check: 'pii', type: 'email', action: 'redact', start: 5, end: 21 },
          { check: 'blocked_terms', type: 'term', action: 'block', start: 28, end: 42 }
        ],
        redacted_text: 'Mail [EMAIL_1] about Project Falcon',
        truncated: false
      });
    });

    it("uses the instance's policy when none is given", async () => {
      expectOk(
        await api().patch('/ai-gateway/config', {
          settings: { guardrails: { secrets: { input: 'redact' } } }
        })
      );

      let result = expectOk(
        await api().post('/ai-gateway/guardrails/test', {
          text: 'Key AKIAIOSFODNN7EXAMPLE'
        })
      );
      expect(result.redacted_text).toBe('Key [SECRET_1]');

      expectOk(await api().patch('/ai-gateway/config', { settings: { guardrails: null } }));
    });
  });
});
