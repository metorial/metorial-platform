import type { CallOptions } from '@mtsrc/ai-gateway-dialects';
import type { GatewayPrincipal, PromptCacheAffinity } from '@mtsrc/ai-gateway-spec';
import { stableHash } from './cacheKey';

let keyLength = 32;

// The opening of a conversation (system prompt, tools, first user message) stays the same across
// its turns and differs between conversations, so it identifies which requests can share a
// provider prompt cache. A caller's own OpenAI `prompt_cache_key` already means exactly that.
let conversationOf = (options: CallOptions) => {
  let callerKey = options.providerOptions?.openai?.promptCacheKey;
  if (typeof callerKey == 'string' && callerKey) return { promptCacheKey: callerKey };

  let firstTurn = options.prompt.findIndex(message => message.role != 'system');

  return {
    system: firstTurn == -1 ? options.prompt : options.prompt.slice(0, firstTurn),
    tools: options.tools ?? [],
    firstUser: options.prompt.find(message => message.role == 'user') ?? null
  };
};

export let promptAffinityKey = (d: {
  options: CallOptions;
  principal: GatewayPrincipal;
  scope: PromptCacheAffinity;
}) => {
  if (d.scope == 'off') return null;

  return stableHash({
    instanceId: d.principal.instance.id,
    tokenId: d.scope == 'token' ? d.principal.token.id : null,
    conversation: conversationOf(d.options)
  }).slice(0, keyLength);
};
