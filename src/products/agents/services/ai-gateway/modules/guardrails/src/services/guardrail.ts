import { badRequestError, ServiceError } from '@lowerdeck/error';
import { Service } from '@lowerdeck/service';
import type { CallOptions, CollectedResponse } from '@mtsrc/ai-gateway-dialects';
import {
  compileGuardrailPolicy,
  createPlaceholders,
  createValueReplacer,
  GuardrailPolicyError,
  isGuardrailPolicyEmpty,
  redact,
  scan,
  validateGuardrailPolicy,
  type CompiledGuardrailPolicy,
  type GuardrailMatch
} from '@mtsrc/ai-gateway-guardrails';
import type {
  GatewayPrincipal,
  GuardrailAction,
  GuardrailCheck,
  GuardrailDirection,
  GuardrailLog,
  GuardrailLogMatch,
  GuardrailPolicy
} from '@mtsrc/ai-gateway-spec';
import { collectPromptTexts, mapBodyStrings, replacePromptTexts } from '../lib/prompt';

let maxScanChars = 2 * 1024 * 1024;
let compiledCacheSize = 500;

export type GuardrailBlock = { check: GuardrailCheck; type: string };

export type GuardrailInputResult = {
  log: GuardrailLog;
  blocked: GuardrailBlock | null;
  redacted: { options: CallOptions; body: unknown } | null;
};

let checkPolicy = (policy: CompiledGuardrailPolicy, check: GuardrailCheck) =>
  check == 'pii' ? policy.pii : check == 'secrets' ? policy.secrets : policy.blockedTerms;

let inputChecks = (policy: CompiledGuardrailPolicy) =>
  (['pii', 'secrets', 'blocked_terms'] as const).filter(check => checkPolicy(policy, check));

let outputChecks = (policy: CompiledGuardrailPolicy) =>
  inputChecks(policy).filter(check => checkPolicy(policy, check)!.output == 'flag');

let inputActionOf = (policy: CompiledGuardrailPolicy, match: GuardrailMatch) =>
  checkPolicy(policy, match.check)!.input;

// Scans at most the first 2 MB of text per direction; the log says when the rest was skipped.
let scanTexts = (
  texts: string[],
  policy: CompiledGuardrailPolicy,
  checks: GuardrailCheck[]
) => {
  let remaining = maxScanChars;
  let truncated = false;

  let matches = texts.map(text => {
    if (remaining <= 0) {
      truncated ||= text.length > 0;
      return [];
    }

    let scanned = text.length > remaining ? text.slice(0, remaining) : text;
    truncated ||= scanned.length < text.length;
    remaining -= scanned.length;

    return scan(scanned, policy, { checks });
  });

  return { matches, truncated };
};

let summarize = (
  matches: GuardrailMatch[],
  direction: GuardrailDirection,
  actionOf: (match: GuardrailMatch) => GuardrailAction
) => {
  let summary = new Map<string, GuardrailLogMatch>();

  for (let match of matches) {
    let action = actionOf(match);
    let key = `${match.check}:${match.type}:${action}`;
    let entry = summary.get(key);

    if (entry) entry.count++;
    else
      summary.set(key, { check: match.check, type: match.type, direction, action, count: 1 });
  }

  return [...summary.values()];
};

class GuardrailServiceImpl {
  private compiled = new Map<string, CompiledGuardrailPolicy>();

  checkInput(d: {
    principal: GatewayPrincipal;
    options: CallOptions;
    body: unknown;
  }): GuardrailInputResult | null {
    let policy = this.compiledFor(d.principal);
    if (!policy) return null;

    let texts = collectPromptTexts(d.options.prompt);
    let { matches, truncated } = scanTexts(texts, policy, inputChecks(policy));
    let actionOf = (match: GuardrailMatch) => inputActionOf(policy, match);

    let all = matches.flat();
    let blocking = all.find(match => actionOf(match) == 'block');
    let log: GuardrailLog = {
      blocked: !!blocking,
      matches: summarize(all, 'input', actionOf),
      truncated
    };

    if (blocking) {
      return { log, blocked: { check: blocking.check, type: blocking.type }, redacted: null };
    }
    if (!all.some(match => actionOf(match) == 'redact')) {
      return { log, blocked: null, redacted: null };
    }

    let placeholders = createPlaceholders();
    let redactedTexts = texts.map((text, index) => {
      let redactable = matches[index]!.filter(match => actionOf(match) == 'redact');
      return redactable.length ? redact(text, redactable, placeholders) : text;
    });
    let replaceValues = createValueReplacer(placeholders.replacements());

    return {
      log,
      blocked: null,
      redacted: {
        options: { ...d.options, prompt: replacePromptTexts(d.options.prompt, redactedTexts) },
        body: mapBodyStrings(d.body, replaceValues)
      }
    };
  }

  checkOutput(d: {
    principal: GatewayPrincipal;
    response: CollectedResponse;
    log: GuardrailLog | undefined;
  }): GuardrailLog | undefined {
    let policy = this.compiledFor(d.principal);
    let checks = policy ? outputChecks(policy) : [];
    if (!policy || !checks.length) return d.log;

    let texts = d.response.content.flatMap(part =>
      part.type == 'text' ? [part.text] : part.type == 'tool-call' ? [part.input] : []
    );
    let { matches, truncated } = scanTexts(texts, policy, checks);

    return {
      blocked: d.log?.blocked ?? false,
      matches: [
        ...(d.log?.matches ?? []),
        ...summarize(matches.flat(), 'output', () => 'flag')
      ],
      truncated: (d.log?.truncated ?? false) || truncated
    };
  }

  test(d: { text: string; policy: GuardrailPolicy | null }) {
    if (!d.policy || isGuardrailPolicyEmpty(d.policy)) {
      return { blocked: false, matches: [], redactedText: d.text, truncated: false };
    }

    this.assertValidPolicy(d.policy);

    let policy = compileGuardrailPolicy(d.policy);
    let {
      matches: [found = []],
      truncated
    } = scanTexts([d.text], policy, inputChecks(policy));
    let redactable = found.filter(match => inputActionOf(policy, match) == 'redact');

    return {
      blocked: found.some(match => inputActionOf(policy, match) == 'block'),
      matches: found.map(match => ({
        check: match.check,
        type: match.type,
        action: inputActionOf(policy, match),
        start: match.start,
        end: match.end
      })),
      redactedText: redactable.length ? redact(d.text, redactable) : d.text,
      truncated
    };
  }

  assertValidPolicy(policy: GuardrailPolicy | null | undefined) {
    if (!policy) return;

    try {
      validateGuardrailPolicy(policy);
    } catch (error) {
      if (error instanceof GuardrailPolicyError) {
        throw new ServiceError(badRequestError({ message: error.message }));
      }
      throw error;
    }
  }

  private compiledFor(principal: GatewayPrincipal) {
    let resolved = principal.rules.guardrails;
    if (!resolved) return null;

    let compiled = this.compiled.get(resolved.key);
    if (compiled) {
      this.compiled.delete(resolved.key);
    } else {
      compiled = compileGuardrailPolicy(resolved.policy);
      if (this.compiled.size >= compiledCacheSize) {
        this.compiled.delete(this.compiled.keys().next().value!);
      }
    }

    this.compiled.set(resolved.key, compiled);

    return compiled;
  }
}

export let guardrailService = Service.create(
  'guardrailService',
  () => new GuardrailServiceImpl()
).build();
