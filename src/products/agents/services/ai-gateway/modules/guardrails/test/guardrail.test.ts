import { isServiceError } from '@lowerdeck/error';
import type { CallOptions, CollectedResponse } from '@mtsrc/ai-gateway-dialects';
import type { GatewayPrincipal, GuardrailPolicy } from '@mtsrc/ai-gateway-spec';
import { describe, expect, it } from 'vitest';
import { collectPromptTexts, mapBodyStrings, replacePromptTexts } from '../src/lib/prompt';
import { resolveGuardrailPolicy } from '../src/lib/resolve';
import { guardrailService } from '../src/services/guardrail';

let principalWith = (policy: GuardrailPolicy | null) =>
  ({
    guardrails: resolveGuardrailPolicy({ token: null, instance: policy })
  }) as GatewayPrincipal;

let prompt: CallOptions['prompt'] = [
  { role: 'system', content: 'System says hi' },
  {
    role: 'user',
    content: [
      { type: 'text', text: 'User text' },
      { type: 'file', mediaType: 'image/png', data: { type: 'data', data: 'aGVsbG8=' } },
      { type: 'file', mediaType: 'text/plain', data: { type: 'text', text: 'Inline file' } }
    ]
  },
  {
    role: 'assistant',
    content: [
      { type: 'reasoning', text: 'Hidden reasoning' },
      { type: 'text', text: 'Assistant text' },
      { type: 'tool-call', toolCallId: 'c1', toolName: 'lookup', input: { q: 'args' } }
    ]
  },
  {
    role: 'tool',
    content: [
      {
        type: 'tool-result',
        toolCallId: 'c1',
        toolName: 'lookup',
        output: { type: 'json', value: { nested: ['Json leaf'], count: 1 } }
      },
      {
        type: 'tool-result',
        toolCallId: 'c2',
        toolName: 'lookup',
        output: { type: 'text', value: 'Tool text' }
      }
    ]
  }
];

let optionsOf = (text: string): CallOptions => ({
  prompt: [{ role: 'user', content: [{ type: 'text', text }] }]
});

let collected = (text: string, toolInput?: string) =>
  ({
    content: [
      { type: 'text', text },
      ...(toolInput
        ? [{ type: 'tool-call', toolCallId: 'c1', toolName: 'send', input: toolInput }]
        : [])
    ]
  }) as unknown as CollectedResponse;

describe('prompt texts', () => {
  it('reads system, text, inline file and tool result texts in order', () => {
    expect(collectPromptTexts(prompt)).toEqual([
      'System says hi',
      'User text',
      'Inline file',
      'Assistant text',
      'Json leaf',
      'Tool text'
    ]);
  });

  it('writes texts back into the same places and leaves everything else alone', () => {
    let replaced = replacePromptTexts(
      prompt,
      collectPromptTexts(prompt).map(text => text.toUpperCase())
    );

    expect(collectPromptTexts(replaced)).toEqual([
      'SYSTEM SAYS HI',
      'USER TEXT',
      'INLINE FILE',
      'ASSISTANT TEXT',
      'JSON LEAF',
      'TOOL TEXT'
    ]);
    expect(JSON.stringify(replaced)).toContain('Hidden reasoning');
    expect(JSON.stringify(replaced)).toContain('aGVsbG8=');
    expect(JSON.stringify(replaced)).toContain('"q":"args"');
  });

  it('leaves binary payloads and URLs in request bodies alone', () => {
    let body = {
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'secret' },
            { type: 'image_url', image_url: { url: 'https://example.com/secret.png' } },
            { type: 'file', file: { file_data: 'secret' } }
          ]
        }
      ],
      note: 'data:text/plain,secret'
    };

    let mapped = mapBodyStrings(body, text => text.replaceAll('secret', 'X')) as typeof body;

    expect(mapped.messages[0]!.content[0]).toEqual({ type: 'text', text: 'X' });
    expect(JSON.stringify(mapped)).toContain('https://example.com/secret.png');
    expect(JSON.stringify(mapped)).toContain('"file_data":"secret"');
    expect(mapped.note).toBe('data:text/plain,secret');
  });
});

describe('policy resolution', () => {
  let instance: GuardrailPolicy = { pii: { input: 'block' } };
  let token: GuardrailPolicy = { secrets: { input: 'flag' } };

  it("replaces the instance policy with the token's", () => {
    expect(resolveGuardrailPolicy({ token, instance })?.policy).toEqual(token);
  });

  it('uses the instance policy when the token has none', () => {
    expect(resolveGuardrailPolicy({ token: null, instance })?.policy).toEqual(instance);
  });

  it('turns guardrails off for a token with an empty policy', () => {
    expect(resolveGuardrailPolicy({ token: {}, instance })).toBeNull();
    expect(resolveGuardrailPolicy({ token: null, instance: null })).toBeNull();
  });

  it('keys equal policies the same and different policies differently', () => {
    let a = resolveGuardrailPolicy({ token: null, instance });
    let b = resolveGuardrailPolicy({ token: null, instance: { pii: { input: 'block' } } });
    let c = resolveGuardrailPolicy({ token, instance });

    expect(a!.key).toBe(b!.key);
    expect(a!.key).not.toBe(c!.key);
  });
});

describe('input checks', () => {
  it('skips principals without a policy', () => {
    expect(
      guardrailService.checkInput({
        principal: principalWith(null),
        options: optionsOf('jane@example.com'),
        body: {}
      })
    ).toBeNull();
  });

  it('reports the first blocking match in text order', () => {
    let result = guardrailService.checkInput({
      principal: principalWith({
        pii: { input: 'block' },
        secrets: { input: 'block' }
      }),
      options: optionsOf('key AKIAIOSFODNN7EXAMPLE then jane@example.com'),
      body: {}
    });

    expect(result!.blocked).toEqual({ check: 'secrets', type: 'aws_access_key' });
    expect(result!.redacted).toBeNull();
    expect(result!.log.blocked).toBe(true);
  });

  it('redacts the prompt and the raw body with the same placeholders', () => {
    let text = 'Mail jane@example.com, call +44 20 7946 0958, mail jane@example.com';
    let result = guardrailService.checkInput({
      principal: principalWith({ pii: { input: 'redact' } }),
      options: optionsOf(text),
      body: {
        messages: [{ role: 'user', content: text }],
        image: { url: 'https://cdn.example.com/jane@example.com.png' }
      }
    });

    let redactedText = 'Mail [EMAIL_1], call [PHONE_1], mail [EMAIL_1]';
    expect(collectPromptTexts(result!.redacted!.options.prompt)).toEqual([redactedText]);
    expect(result!.redacted!.body).toEqual({
      messages: [{ role: 'user', content: redactedText }],
      image: { url: 'https://cdn.example.com/jane@example.com.png' }
    });
    expect(result!.log).toEqual({
      blocked: false,
      matches: [
        { check: 'pii', type: 'email', direction: 'input', action: 'redact', count: 2 },
        { check: 'pii', type: 'phone', direction: 'input', action: 'redact', count: 1 }
      ],
      truncated: false
    });
  });

  it('only looks for the configured personal data types', () => {
    let result = guardrailService.checkInput({
      principal: principalWith({ pii: { input: 'flag', types: ['phone'] } }),
      options: optionsOf('jane@example.com'),
      body: {}
    });

    expect(result!.log.matches).toEqual([]);
  });

  it('flags without redacting when the policy mixes flag and redact', () => {
    let result = guardrailService.checkInput({
      principal: principalWith({
        pii: { input: 'redact' },
        blockedTerms: { input: 'flag', terms: ['Project Falcon'] }
      }),
      options: optionsOf('project   falcon for jane@example.com'),
      body: {}
    });

    expect(collectPromptTexts(result!.redacted!.options.prompt)).toEqual([
      'project   falcon for [EMAIL_1]'
    ]);
    expect(result!.log.matches).toEqual([
      { check: 'blocked_terms', type: 'term', direction: 'input', action: 'flag', count: 1 },
      { check: 'pii', type: 'email', direction: 'input', action: 'redact', count: 1 }
    ]);
  });
});

describe('output checks', () => {
  let principal = principalWith({
    pii: { input: 'redact', output: 'flag' },
    secrets: { input: 'block' }
  });

  it('adds output flags to the input log', () => {
    let log = guardrailService.checkOutput({
      principal,
      response: collected('Ask jane@example.com', '{"to":"bob@example.com"}'),
      log: {
        blocked: false,
        matches: [
          { check: 'pii', type: 'email', direction: 'input', action: 'redact', count: 1 }
        ],
        truncated: false
      }
    });

    expect(log).toEqual({
      blocked: false,
      matches: [
        { check: 'pii', type: 'email', direction: 'input', action: 'redact', count: 1 },
        { check: 'pii', type: 'email', direction: 'output', action: 'flag', count: 2 }
      ],
      truncated: false
    });
  });

  it('only runs checks that scan output', () => {
    let log = guardrailService.checkOutput({
      principal,
      response: collected('AKIAIOSFODNN7EXAMPLE'),
      log: undefined
    });

    expect(log).toEqual({ blocked: false, matches: [], truncated: false });
  });

  it('keeps the log as it is when no check scans output', () => {
    expect(
      guardrailService.checkOutput({
        principal: principalWith({ pii: { input: 'flag' } }),
        response: collected('jane@example.com'),
        log: undefined
      })
    ).toBeUndefined();
  });
});

describe('policy test', () => {
  it('returns matches with offsets and the redacted text', () => {
    let text = 'Mail jane@example.com about Falcon';
    let result = guardrailService.test({
      text,
      policy: {
        pii: { input: 'redact' },
        blockedTerms: { input: 'block', terms: ['falcon'] }
      }
    });

    expect(result).toEqual({
      blocked: true,
      matches: [
        { check: 'pii', type: 'email', action: 'redact', start: 5, end: 21 },
        { check: 'blocked_terms', type: 'term', action: 'block', start: 28, end: 34 }
      ],
      redactedText: 'Mail [EMAIL_1] about Falcon',
      truncated: false
    });
  });

  it('finds nothing without a policy', () => {
    expect(guardrailService.test({ text: 'jane@example.com', policy: null })).toEqual({
      blocked: false,
      matches: [],
      redactedText: 'jane@example.com',
      truncated: false
    });
  });

  it('rejects terms that are too short once whitespace is collapsed', () => {
    let error: unknown;
    try {
      guardrailService.assertValidPolicy({
        blockedTerms: { input: 'block', terms: ['  a  '] }
      });
    } catch (caught) {
      error = caught;
    }

    expect(isServiceError(error)).toBe(true);
  });
});
