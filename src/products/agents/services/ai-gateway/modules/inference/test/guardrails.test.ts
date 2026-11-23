import { resolveGuardrailPolicy } from '@mtsrc/ai-gateway-module-guardrails';
import type { GuardrailPolicy, ResolvedInstanceSettings } from '@mtsrc/ai-gateway-spec';
import { describe, expect, it, vi } from 'vitest';
import type { InferenceLimiter } from '../src/lib/limiter';
import type { InferenceResult } from '../src/lib/runner';
import {
  bodies,
  createControlledModel,
  dialects,
  eventData,
  finishPart,
  principalWith,
  readEvents,
  setupRunner,
  textParts
} from './fixtures';

let principalWithPolicy = (
  policy: GuardrailPolicy,
  settings: Partial<ResolvedInstanceSettings> = {}
) => ({
  ...principalWith(settings),
  guardrails: resolveGuardrailPolicy({ token: null, instance: policy })
});

let answering = (text = 'Hi') => createControlledModel([...textParts(text), finishPart()]);

let promptText = (call: { prompt: unknown }) => JSON.stringify(call.prompt);

let expectError = (result: InferenceResult) => {
  if (result.type != 'error') throw new Error(`Expected an error, got ${result.type}`);
  return result;
};

let userMessage = {
  openai_chat: (text: string) =>
    bodies.openai_chat({ messages: [{ role: 'user', content: text }] }),
  anthropic_messages: (text: string) =>
    bodies.anthropic_messages({ messages: [{ role: 'user', content: text }] }),
  open_responses: (text: string) => bodies.open_responses({ input: text })
};

describe('input guardrails', () => {
  it.each(dialects)(
    'blocks a %s request before limits and routing, without logging content',
    async dialect => {
      let limiter: InferenceLimiter = {
        acquire: vi.fn(async () => ({ allowed: true as const, headers: {} })),
        settle: vi.fn(async () => {})
      };
      let model = answering();
      let { run, deps, logs } = setupRunner({ models: { off_1: model.model }, limiter });

      let result = expectError(
        await run(
          { dialect, body: userMessage[dialect]('Mail me at jane.doe@example.com') },
          principalWithPolicy(
            { pii: { input: 'block' } },
            { contentLogging: { enabled: true, retentionDays: 7 } }
          )
        )
      );

      expect(result.error).toMatchObject({ status: 400, code: 'guardrail_blocked' });
      expect(result.error.message).toContain('pii');
      expect(result.error.message).not.toContain('jane.doe');
      expect(limiter.acquire).not.toHaveBeenCalled();
      expect(deps.route).not.toHaveBeenCalled();
      expect(model.calls).toHaveLength(0);

      expect(logs).toHaveLength(1);
      expect(logs[0]!.content).toBeUndefined();
      expect(logs[0]!.log).toMatchObject({
        status: 'rejected',
        error: { code: 'guardrail_blocked', stage: 'request' },
        guardrails: {
          blocked: true,
          matches: [
            { check: 'pii', type: 'email', direction: 'input', action: 'block', count: 1 }
          ],
          truncated: false
        }
      });
    }
  );

  it('does not name the matched term when a blocked term blocks', async () => {
    let { run } = setupRunner({ models: { off_1: answering().model } });

    let result = expectError(
      await run(
        {
          dialect: 'openai_chat',
          body: userMessage.openai_chat('Tell me about Project Falcon')
        },
        principalWithPolicy({ blockedTerms: { input: 'block', terms: ['project falcon'] } })
      )
    );

    expect(result.error.code).toBe('guardrail_blocked');
    expect(result.error.message.toLowerCase()).not.toContain('falcon');
  });

  it.each(dialects)(
    'sends redacted %s prompts upstream, to routing and to content logging',
    async dialect => {
      let model = answering();
      let { run, deps, logs } = setupRunner({ models: { off_1: model.model } });

      let result = await run(
        {
          dialect,
          body: userMessage[dialect](
            'Write to jane.doe@example.com and again to jane.doe@example.com'
          )
        },
        principalWithPolicy(
          { pii: { input: 'redact' } },
          { contentLogging: { enabled: true, retentionDays: 7 } }
        )
      );

      expect(result.type).toBe('json');
      expect(model.calls).toHaveLength(1);
      expect(promptText(model.calls[0]!)).toContain('[EMAIL_1] and again to [EMAIL_1]');
      expect(promptText(model.calls[0]!)).not.toContain('jane.doe');

      let [routed] = deps.route.mock.calls[0] as unknown as [{ body: unknown }];
      let routedBody = JSON.stringify(routed.body);
      expect(routedBody).toContain('[EMAIL_1]');
      expect(routedBody).not.toContain('jane.doe');

      expect(JSON.stringify(logs[0]!.content!.request)).not.toContain('jane.doe');
      expect(logs[0]!.log).toMatchObject({
        status: 'succeeded',
        guardrails: {
          blocked: false,
          matches: [
            { check: 'pii', type: 'email', direction: 'input', action: 'redact', count: 2 }
          ]
        }
      });
    }
  );

  it('lets flagged requests through unchanged and records the flag', async () => {
    let model = answering();
    let { run, logs } = setupRunner({ models: { off_1: model.model } });

    await run(
      {
        dialect: 'openai_chat',
        body: userMessage.openai_chat('My key is AKIAIOSFODNN7EXAMPLE')
      },
      principalWithPolicy({ secrets: { input: 'flag' } })
    );

    expect(promptText(model.calls[0]!)).toContain('AKIAIOSFODNN7EXAMPLE');
    expect(logs[0]!.log.guardrails).toEqual({
      blocked: false,
      matches: [
        {
          check: 'secrets',
          type: 'aws_access_key',
          direction: 'input',
          action: 'flag',
          count: 1
        }
      ],
      truncated: false
    });
  });

  it('leaves the request and log alone without a policy', async () => {
    let model = answering();
    let { run, logs } = setupRunner({ models: { off_1: model.model } });

    await run({
      dialect: 'openai_chat',
      body: userMessage.openai_chat('jane.doe@example.com')
    });

    expect(promptText(model.calls[0]!)).toContain('jane.doe@example.com');
    expect(logs[0]!.log.guardrails).toBeUndefined();
  });

  it('blocks token counting requests too', async () => {
    let { run, deps } = setupRunner({ models: { off_1: answering().model } });

    let result = expectError(
      await run(
        {
          dialect: 'anthropic_messages',
          body: userMessage.anthropic_messages('jane.doe@example.com'),
          countTokens: true
        },
        principalWithPolicy({ pii: { input: 'block' } })
      )
    );

    expect(result.error.code).toBe('guardrail_blocked');
    expect(deps.countTokens).not.toHaveBeenCalled();
  });
});

describe('output guardrails', () => {
  let policy: GuardrailPolicy = { pii: { input: 'flag', output: 'flag' } };

  it('flags matches in a buffered response without changing it', async () => {
    let model = answering('Reach support at help@example.com');
    let { run, logs } = setupRunner({ models: { off_1: model.model } });

    let result = await run(
      { dialect: 'openai_chat', body: userMessage.openai_chat('Hello there') },
      principalWithPolicy(policy)
    );

    expect(JSON.stringify(result)).toContain('help@example.com');
    expect(logs[0]!.log.guardrails).toEqual({
      blocked: false,
      matches: [
        { check: 'pii', type: 'email', direction: 'output', action: 'flag', count: 1 }
      ],
      truncated: false
    });
  });

  it('flags matches in a streamed response once it finished', async () => {
    let model = answering('Reach support at help@example.com');
    let { run, logs } = setupRunner({ models: { off_1: model.model } });

    let result = await run(
      {
        dialect: 'anthropic_messages',
        body: { ...userMessage.anthropic_messages('Write to me@example.com'), stream: true }
      },
      principalWithPolicy(policy)
    );
    if (result.type != 'stream') throw new Error(`Expected a stream, got ${result.type}`);

    let data = eventData(await readEvents(result.events));
    expect(JSON.stringify(data)).toContain('help@example.com');
    expect(logs[0]!.log.guardrails!.matches).toEqual([
      { check: 'pii', type: 'email', direction: 'input', action: 'flag', count: 1 },
      { check: 'pii', type: 'email', direction: 'output', action: 'flag', count: 1 }
    ]);
  });

  it('does not scan output when no check asks for it', async () => {
    let model = answering('Reach support at help@example.com');
    let { run, logs } = setupRunner({ models: { off_1: model.model } });

    await run(
      { dialect: 'openai_chat', body: userMessage.openai_chat('Hello there') },
      principalWithPolicy({ pii: { input: 'flag' } })
    );

    expect(logs[0]!.log.guardrails!.matches).toEqual([]);
  });
});
