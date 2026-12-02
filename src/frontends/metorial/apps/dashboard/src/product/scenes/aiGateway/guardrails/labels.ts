import type { GuardrailCheckAction, GuardrailCheckId, GuardrailInputAction } from './policy';

export let guardrailActionColors: Record<GuardrailInputAction, 'red' | 'blue' | 'orange'> = {
  block: 'red',
  redact: 'blue',
  flag: 'orange'
};

export let guardrailActionLabels: Record<GuardrailCheckAction, string> = {
  off: 'Off',
  block: 'Block',
  redact: 'Redact',
  flag: 'Flag'
};

export let guardrailActionDescriptions: Record<GuardrailCheckAction, string> = {
  off: 'Not checked.',
  block: 'Rejects the request with a 400 before the model is called.',
  redact: 'Replaces matches with placeholders before the request is sent.',
  flag: 'Records the match on the request log and sends the request unchanged.'
};

export let guardrailCheckLabels: Record<string, string> = {
  pii: 'Personal Data',
  secrets: 'Secrets',
  blocked_terms: 'Custom Terms'
};

export let guardrailChecks: Record<GuardrailCheckId, { title: string; description: string }> =
  {
    pii: {
      title: 'Personal Data',
      description:
        'Email addresses, phone numbers, credit cards, IBANs, US SSNs and IP addresses.'
    },
    secrets: {
      title: 'Secrets',
      description: 'API keys in known formats, private keys and JWTs.'
    },
    blockedTerms: {
      title: 'Custom Terms',
      description: 'Words or phrases you never want sent to a model.'
    }
  };

export let secretFormats = [
  'AWS',
  'GitHub',
  'OpenAI',
  'Anthropic',
  'Stripe',
  'Slack',
  'Google',
  'Metorial',
  'Private Keys',
  'JWTs'
];

let typeLabels: Record<string, string> = {
  email: 'Email',
  phone: 'Phone',
  credit_card: 'Credit Card',
  iban: 'IBAN',
  ssn: 'US SSN',
  ip_address: 'IP Address',
  term: 'Term',
  anthropic_key: 'Anthropic Key',
  aws_access_key: 'AWS Access Key',
  github_token: 'GitHub Token',
  google_api_key: 'Google API Key',
  google_oauth_secret: 'Google OAuth Secret',
  jwt: 'JWT',
  metorial_key: 'Metorial Key',
  openai_key: 'OpenAI Key',
  private_key: 'Private Key',
  slack_token: 'Slack Token',
  slack_webhook: 'Slack Webhook',
  stripe_key: 'Stripe Key'
};

export let formatGuardrailType = (type: string) =>
  typeLabels[type] ??
  type
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
