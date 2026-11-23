import { eventually, expectServiceError } from '@metorial/e2e';
import { catalogModels } from '@mtsrc/ai-gateway-testing';
import { describe, expect, it } from 'vitest';
import { anthropicHeaders, gateway, inferenceRest } from '../support/client';
import {
  chat,
  createConnection,
  createTenant,
  createToken,
  useCatalog,
  useUpstream,
  type Tenant
} from '../support/fixtures';

let email = 'jane.doe@example.com';

describe('ai-gateway inference guardrails', () => {
  useCatalog();
  let upstream = useUpstream();

  let onlyLog = async (tenant: Tenant) => {
    let page: Awaited<ReturnType<typeof gateway.inferenceLog.list>> | undefined;
    await eventually(async () => {
      page = await gateway.inferenceLog.list({
        organizationId: tenant.organization.id,
        instanceId: tenant.instance.id
      });
      expect(page.items).toHaveLength(1);
    });

    return await gateway.inferenceLog.get({
      organizationId: tenant.organization.id,
      inferenceLogId: page!.items[0]!.id,
      includeContent: true
    });
  };

  let tenantWith = async (guardrails: Record<string, unknown>) => {
    let tenant = await createTenant({
      settings: { contentLogging: { enabled: true, retentionDays: 3 }, guardrails }
    });
    await createConnection(tenant);
    return tenant;
  };

  describe('blocking', () => {
    it('rejects an OpenAI request without calling the model or storing content', async () => {
      let tenant = await tenantWith({ pii: { input: 'block' } });
      let token = await createToken(tenant, {
        limits: [
          { id: 'daily', metric: 'requests', amount: 1, interval: '1d', mode: 'enforce' }
        ]
      });

      let blocked = await chat(token.secret, catalogModels.haiku, {
        messages: [{ role: 'user', content: `Write to ${email}` }]
      });

      expect(blocked.status).toBe(400);
      expect(blocked.body.error).toMatchObject({
        type: 'invalid_request_error',
        code: 'guardrail_blocked'
      });
      expect(JSON.stringify(blocked.body)).not.toContain(email);
      expect(upstream.requests).toEqual([]);

      let log = await onlyLog(tenant);
      expect(log.status).toBe('rejected');
      expect(log.error).toMatchObject({ code: 'guardrail_blocked' });
      expect(log.guardrails).toEqual({
        blocked: true,
        matches: [
          { check: 'pii', type: 'email', direction: 'input', action: 'block', count: 1 }
        ],
        truncated: false
      });
      expect(log.content ?? null).toBeNull();
      expect(JSON.stringify(log)).not.toContain(email);

      expect((await chat(token.secret, catalogModels.haiku)).status).toBe(200);
    });

    it('rejects an Anthropic request in the Anthropic error format', async () => {
      let tenant = await tenantWith({
        blockedTerms: { input: 'block', terms: ['project falcon'] }
      });
      let token = await createToken(tenant);

      let blocked = await inferenceRest(token.secret).post('/v1/messages', {
        body: {
          model: catalogModels.haiku,
          max_tokens: 10,
          messages: [{ role: 'user', content: 'Status of PROJECT FALCON?' }]
        },
        headers: anthropicHeaders
      });

      expect(blocked.status).toBe(400);
      expect(blocked.body).toMatchObject({
        type: 'error',
        error: { type: 'invalid_request_error' }
      });
      expect(blocked.body.error.message.toLowerCase()).not.toContain('falcon');
      expect(upstream.requests).toEqual([]);
    });
  });

  describe('redaction', () => {
    it('sends and stores only the redacted prompt', async () => {
      let tenant = await tenantWith({ pii: { input: 'redact' } });
      let token = await createToken(tenant);

      let response = await chat(token.secret, catalogModels.haiku, {
        messages: [{ role: 'user', content: `Write to ${email}, then ${email} again` }]
      });

      expect(response.status).toBe(200);
      expect(upstream.requests).toHaveLength(1);
      let sent = JSON.stringify(upstream.requests[0]!.body);
      expect(sent).toContain('Write to [EMAIL_1], then [EMAIL_1] again');
      expect(sent).not.toContain(email);

      let log = await onlyLog(tenant);
      expect(log.guardrails).toMatchObject({
        blocked: false,
        matches: [
          { check: 'pii', type: 'email', direction: 'input', action: 'redact', count: 2 }
        ]
      });
      expect(JSON.stringify(log.content)).toContain('[EMAIL_1]');
      expect(JSON.stringify(log)).not.toContain(email);
    });
  });

  describe('output flags', () => {
    let policy = { secrets: { input: 'flag', output: 'flag' } };

    it('flags a buffered response', async () => {
      let tenant = await tenantWith(policy);
      let token = await createToken(tenant);
      upstream.respond({ steps: [{ type: 'text', text: 'Use AKIAIOSFODNN7EXAMPLE' }] });

      let response = await chat(token.secret, catalogModels.haiku);

      expect(response.status).toBe(200);
      expect(JSON.stringify(response.body)).toContain('AKIAIOSFODNN7EXAMPLE');
      expect((await onlyLog(tenant)).guardrails!.matches).toEqual([
        {
          check: 'secrets',
          type: 'aws_access_key',
          direction: 'output',
          action: 'flag',
          count: 1
        }
      ]);
    });

    it('flags a streamed response', async () => {
      let tenant = await tenantWith(policy);
      let token = await createToken(tenant);
      upstream.respond({ steps: [{ type: 'text', text: 'Use AKIAIOSFODNN7EXAMPLE' }] });

      let response = await chat(token.secret, catalogModels.haiku, { stream: true });

      expect(response.status).toBe(200);
      expect((await onlyLog(tenant)).guardrails!.matches).toEqual([
        {
          check: 'secrets',
          type: 'aws_access_key',
          direction: 'output',
          action: 'flag',
          count: 1
        }
      ]);
    });
  });

  describe('token policies', () => {
    it("replace the instance's policy, and an empty policy turns guardrails off", async () => {
      let tenant = await tenantWith({ pii: { input: 'block' } });
      let off = await createToken(tenant, { guardrails: {} });
      let own = await createToken(tenant, { guardrails: { secrets: { input: 'block' } } });
      let prompt = { messages: [{ role: 'user', content: `Write to ${email}` }] };

      expect((await chat(off.secret, catalogModels.haiku, prompt)).status).toBe(200);
      expect((await chat(own.secret, catalogModels.haiku, prompt)).status).toBe(200);
      expect(
        (
          await chat(own.secret, catalogModels.haiku, {
            messages: [{ role: 'user', content: 'Key AKIAIOSFODNN7EXAMPLE' }]
          })
        ).status
      ).toBe(400);
    });

    it('apply as soon as the token is updated', async () => {
      let tenant = await tenantWith({});
      let token = await createToken(tenant);
      let prompt = { messages: [{ role: 'user', content: `Write to ${email}` }] };
      expect((await chat(token.secret, catalogModels.haiku, prompt)).status).toBe(200);

      let updated = await gateway.gatewayToken.update({
        organizationId: tenant.organization.id,
        gatewayTokenId: token.id,
        guardrails: { pii: { input: 'block' } }
      });
      expect(updated.guardrails).toEqual({ pii: { input: 'block' } });

      expect((await chat(token.secret, catalogModels.haiku, prompt)).status).toBe(400);

      await gateway.gatewayToken.update({
        organizationId: tenant.organization.id,
        gatewayTokenId: token.id,
        guardrails: null
      });
      expect((await chat(token.secret, catalogModels.haiku, prompt)).status).toBe(200);
    });

    it('reject invalid blocked terms', async () => {
      let tenant = await createTenant();

      await expectServiceError(
        createToken(tenant, {
          guardrails: { blockedTerms: { input: 'block', terms: ['  a  '] } }
        }),
        'bad_request'
      );
    });
  });

  describe('test endpoint', () => {
    it("checks a text against the instance's policy or a given one", async () => {
      let tenant = await tenantWith({ pii: { input: 'redact' } });

      let instancePolicy = await gateway.guardrail.test({
        ...tenant.scope,
        text: `Mail ${email}`
      });
      expect(instancePolicy).toMatchObject({
        blocked: false,
        matches: [{ check: 'pii', type: 'email', action: 'redact', start: 5, end: 25 }],
        redactedText: 'Mail [EMAIL_1]'
      });

      let given = await gateway.guardrail.test({
        ...tenant.scope,
        text: `Mail ${email}`,
        policy: { pii: { input: 'block' } }
      });
      expect(given).toMatchObject({ blocked: true, redactedText: `Mail ${email}` });
    });
  });
});
