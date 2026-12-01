import type { CallOptions } from '@mtsrc/ai-gateway-dialects';
import type { ProviderPromptCaching } from '@mtsrc/ai-gateway-providers';
import type { ParameterOverrides, PromptCachingMode } from '@mtsrc/ai-gateway-spec';

type ProviderOptions = CallOptions['providerOptions'];

// Virtual model overrides win over what the caller asked for: they exist to pin cost and
// behaviour of a route regardless of the client.
export let applyOverrides = (
  options: CallOptions,
  overrides: ParameterOverrides | null
): CallOptions => {
  if (!overrides) return options;

  return {
    ...options,
    reasoning: overrides.reasoningEffort ?? options.reasoning,
    maxOutputTokens: overrides.maxOutputTokens ?? options.maxOutputTokens,
    temperature: overrides.temperature ?? options.temperature
  };
};

let breakpointIn = (providerOptions: ProviderOptions) =>
  providerOptions?.anthropic?.cacheControl != null;

let hasBreakpoint = (options: CallOptions) =>
  breakpointIn(options.providerOptions) ||
  (options.tools ?? []).some(tool =>
    breakpointIn((tool as { providerOptions?: ProviderOptions }).providerOptions)
  ) ||
  options.prompt.some(
    message =>
      breakpointIn(message.providerOptions) ||
      (Array.isArray(message.content) &&
        message.content.some(part => breakpointIn(part.providerOptions)))
  );

let withProviderOption = (
  options: CallOptions,
  namespace: string,
  key: string,
  value: NonNullable<ProviderOptions>[string][string]
): CallOptions => ({
  ...options,
  providerOptions: {
    ...options.providerOptions,
    [namespace]: { ...options.providerOptions?.[namespace], [key]: value }
  }
});

// Runs per candidate on the options sent to that candidate only, after the response-cache key is
// computed, so it changes neither the key nor what a fallback provider receives.
export let applyPromptCaching = (d: {
  options: CallOptions;
  caching: ProviderPromptCaching | null;
  mode: PromptCachingMode;
  affinityKey: string | null;
}): CallOptions => {
  if (d.mode != 'auto') return d.options;

  if (d.caching?.automatic == 'anthropic_cache_control') {
    if (hasBreakpoint(d.options)) return d.options;
    return withProviderOption(d.options, 'anthropic', 'cacheControl', { type: 'ephemeral' });
  }

  if (d.caching?.automatic == 'openai_prompt_cache_key') {
    if (!d.affinityKey || d.options.providerOptions?.openai?.promptCacheKey != null) {
      return d.options;
    }
    return withProviderOption(d.options, 'openai', 'promptCacheKey', d.affinityKey);
  }

  return d.options;
};

export let promptStats = (options: CallOptions) => ({
  messageCount: options.prompt.filter(message => message.role != 'system').length,
  toolCount: options.tools?.length ?? 0,
  maxOutputTokens: options.maxOutputTokens
});
