import { createError } from '@lowerdeck/error';

export let modelNotFoundError = createError({
  status: 404,
  code: 'model_not_found',
  message: 'The requested model does not exist.',
  hint: 'Use a unified model id like "anthropic/claude-sonnet-4.5", or pin a provider like "openai:gpt-4o".'
});

export let modelUnavailableError = createError({
  status: 404,
  code: 'model_unavailable',
  message: 'No provider is available to serve the requested model.',
  hint: 'Connect a provider that offers this model, or use a model the metorial provider supports.'
});

export let modelBlockedError = createError({
  status: 403,
  code: 'model_blocked',
  message: 'The requested model is blocked by a model access rule.',
  hint: 'Ask an administrator to allow the model in the AI gateway rules.'
});

export let providerBlockedError = createError({
  status: 403,
  code: 'provider_blocked',
  message:
    'Every provider that could serve the requested model is blocked by a model access rule.',
  hint: "Ask an administrator to allow one of the model's providers in the AI gateway rules."
});
