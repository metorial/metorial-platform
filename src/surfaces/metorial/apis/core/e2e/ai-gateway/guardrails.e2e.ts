import {
  bootstrapOrganization,
  expectAuthMatrix,
  expectError,
  expectOk,
  expectPresented,
  listAll,
  uniqueId,
  useOrganization
} from '@metorial/e2e';
import { beforeEach, describe, expect, it } from 'vitest';
import { crossTenantClients, gatewayPath } from './_shared';

describe('api-core ai-gateway: guardrails', () => {
  let org: Awaited<ReturnType<typeof bootstrapOrganization>>;
  let otherOrg = useOrganization();

  beforeEach(async () => {
    org = await bootstrapOrganization();
  });

  let api = () => org.clients.instance;

  let policy = {
    pii: { input: 'redact', output: 'flag', types: ['email', 'phone'] },
    blocked_terms: { input: 'block', terms: ['project falcon'] }
  };

  let putGlobalRules = (config: Record<string, unknown>) =>
    api().put('/ai-gateway/custom-rules', { scope: 'instance', config });

  let secrets = (input: 'block' | 'redact') => ({ enabled: true, input });

  it('sets, replaces and clears the instance policy', async () => {
    let initial = await listAll(api(), '/ai-gateway/custom-rules', {
      query: { scope: 'instance' }
    });
    expect(initial[0]?.config.guardrails ?? null).toBeNull();

    let set = expectOk(
      await putGlobalRules({
        guardrails: {
          pii: { enabled: true, ...policy.pii },
          blocked_terms: { enabled: true, ...policy.blocked_terms }
        }
      })
    );
    expect(set.config.guardrails).toMatchObject({
      pii: { enabled: true, ...policy.pii },
      blocked_terms: { enabled: true, ...policy.blocked_terms },
      secrets: null
    });

    let replaced = expectOk(
      await putGlobalRules({ guardrails: { secrets: secrets('block') } })
    );
    expect(replaced.config.guardrails).toMatchObject({
      pii: null,
      secrets: { enabled: true, input: 'block', output: null },
      blocked_terms: null
    });

    let untouched = expectOk(await putGlobalRules({ response_cache: { enabled: false } }));
    expect(untouched.config.guardrails).toEqual(replaced.config.guardrails);

    let cleared = expectOk(await putGlobalRules({ guardrails: null }));
    expect(cleared.config.guardrails).toBeNull();
  });

  it('rejects invalid policies', async () => {
    for (let blocked_terms of [
      { enabled: true, input: 'redact', terms: ['falcon'] },
      { enabled: true, input: 'block', terms: ['  a  '] }
    ]) {
      expectError(await putGlobalRules({ guardrails: { blocked_terms } }), 400);
    }
  });

  it('resolves a token override and inherits the instance policy when cleared', async () => {
    expectOk(await putGlobalRules({ guardrails: { secrets: secrets('redact') } }));
    let token = expectOk(await api().post('/ai-gateway/tokens', { name: uniqueId('token') }));

    let effective = async () =>
      expectOk(
        await api().get('/ai-gateway/effective-rules', {
          query: { subject_kind: 'token', subject_id: token.id }
        })
      );
    let putTokenPolicy = (guardrails: Record<string, unknown> | null) =>
      api().put('/ai-gateway/custom-rules', {
        scope: 'token',
        token_id: token.id,
        config: { guardrails }
      });

    expect((await effective()).guardrails.secrets).toMatchObject({ input: 'redact' });

    expectOk(await putTokenPolicy({ secrets: secrets('block') }));
    expect((await effective()).guardrails.secrets).toMatchObject({ input: 'block' });

    expectOk(await putTokenPolicy({ secrets: { enabled: false } }));
    expect((await effective()).guardrails?.secrets ?? null).toBeNull();

    expectOk(await putTokenPolicy(null));
    expect((await effective()).guardrails.secrets).toMatchObject({ input: 'redact' });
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
      expectOk(await putGlobalRules({ guardrails: { secrets: secrets('redact') } }));

      let result = expectOk(
        await api().post('/ai-gateway/guardrails/test', {
          text: 'Key AKIAIOSFODNN7EXAMPLE'
        })
      );
      expect(result.redacted_text).toBe('Key [SECRET_1]');
    });
  });
});
