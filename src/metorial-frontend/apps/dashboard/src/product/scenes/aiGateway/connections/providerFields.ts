export type ProviderField = {
  key: string;
  target: 'credentials' | 'config';
  label: string;
  placeholder?: string;
  description?: string;
  secret?: boolean;
  pattern?: RegExp;
  patternMessage?: string;
};

export type ProviderFieldValues = Record<string, string>;

let keyHints: Record<string, string> = {
  openai: 'Starts with sk-',
  anthropic: 'Starts with sk-ant-',
  groq: 'Starts with gsk_',
  xai: 'Starts with xai-',
  'google-ai-studio': 'Starts with AIza'
};

let keyPlaceholders: Record<string, string> = {
  openai: 'sk-...',
  anthropic: 'sk-ant-...',
  groq: 'gsk_...',
  xai: 'xai-...',
  'google-ai-studio': 'AIza...'
};

let configFields: Record<string, ProviderField[]> = {
  azure: [
    {
      key: 'resourceName',
      target: 'config',
      label: 'Resource Name',
      placeholder: 'my-resource',
      description:
        'The name of your Azure AI Foundry resource, as in https://my-resource.openai.azure.com.',
      pattern: /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/,
      patternMessage:
        'Use 3 to 64 lowercase letters, digits and hyphens, without a hyphen at either end.'
    }
  ]
};

export let getProviderFields = (providerSlug: string): ProviderField[] => [
  ...(configFields[providerSlug] ?? []),
  {
    key: 'apiKey',
    target: 'credentials',
    label: 'API Key',
    placeholder: keyPlaceholders[providerSlug] ?? 'Paste your API key',
    description: keyHints[providerSlug],
    secret: true
  }
];

export let getInitialFieldValues = (
  fields: ProviderField[],
  config: Record<string, unknown> = {}
): ProviderFieldValues =>
  Object.fromEntries(
    fields.map(field => [
      field.key,
      field.target == 'config' && config[field.key] !== undefined
        ? String(config[field.key])
        : ''
    ])
  );

export let getProviderFieldErrors = (
  fields: ProviderField[],
  values: ProviderFieldValues,
  opts: { secretsOptional?: boolean } = {}
) => {
  let errors: Record<string, string> = {};

  for (let field of fields) {
    let value = values[field.key]?.trim() ?? '';

    if (!value) {
      if (!(field.secret && opts.secretsOptional))
        errors[field.key] = `${field.label} is required`;
      continue;
    }

    if (field.pattern && !field.pattern.test(value)) {
      errors[field.key] = field.patternMessage ?? `${field.label} is not valid`;
    }
  }

  return errors;
};

export let toConnectionCredentials = (
  fields: ProviderField[],
  values: ProviderFieldValues,
  current: { config?: Record<string, unknown> } = {}
) => {
  let credentials: Record<string, string> = {};
  let config: Record<string, string> = {};

  for (let field of fields) {
    let value = values[field.key]?.trim() ?? '';
    if (!value) continue;

    if (field.target == 'credentials') credentials[field.key] = value;
    else if (current.config?.[field.key] !== value) config[field.key] = value;
  }

  return {
    ...(Object.keys(credentials).length ? { credentials } : {}),
    ...(Object.keys(config).length
      ? {
          config: { ...current.config, ...config } as Record<string, string | number | boolean>
        }
      : {})
  };
};
