import type { GuardrailInputAction } from './policy';

export let guardrailActionColors: Record<GuardrailInputAction, 'red' | 'blue' | 'orange'> = {
  block: 'red',
  redact: 'blue',
  flag: 'orange'
};

export let guardrailActionLabels: Record<GuardrailInputAction, string> = {
  block: 'Block',
  redact: 'Redact',
  flag: 'Flag'
};

export let guardrailActionDescriptions: Record<GuardrailInputAction, string> = {
  block: 'Rejects the request with a 400 before the model is called.',
  redact: 'Replaces matches with placeholders before the request is sent.',
  flag: 'Records the match on the request log and sends the request unchanged.'
};

export let guardrailCheckLabels: Record<string, string> = {
  pii: 'Personal Data',
  secrets: 'Secrets',
  blocked_terms: 'Blocked Terms'
};

let typeLabels: Record<string, string> = {
  email: 'Email',
  phone: 'Phone',
  credit_card: 'Credit Card',
  iban: 'IBAN',
  ssn: 'SSN',
  ip_address: 'IP Address',
  term: 'Term'
};

export let formatGuardrailType = (type: string) =>
  typeLabels[type] ??
  type
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
