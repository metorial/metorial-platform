import { deploymentIdentifier } from '@metorial/multi-region';

export let slackActionIds = {
  connect: 'pas_connect',
  openLink: 'pas_open',
  selectLink: 'pas_select_link',
  disconnectLink: 'pas_disconnect_link',
  answerEarlier: 'pas_answer_earlier'
} as const;

/**
 * Every value carries the cell (`c`) that owns the referenced records, so the global router
 * can forward the interaction without looking anything up.
 */
export type SlackActionValue = {
  c: string;
  s?: string;
  m?: string;
  t?: string;
  q?: string;
  o?: string;
  l?: string;
  r?: string;
};

export let encodeActionValue = (
  value: Omit<SlackActionValue, 'c'>,
  cell: string = deploymentIdentifier
) => JSON.stringify({ c: cell, ...value });

export let decodeActionValue = (raw: string | undefined | null): SlackActionValue | null => {
  if (!raw) return null;

  try {
    let parsed = JSON.parse(raw);
    if (parsed && typeof parsed == 'object' && typeof parsed.c == 'string') {
      return parsed as SlackActionValue;
    }
  } catch {}

  return null;
};

export let isLocalActionValue = (value: SlackActionValue | null) =>
  value?.c == deploymentIdentifier;

export let createCellScopedState = (random: string) => `${deploymentIdentifier}.${random}`;

export let getStateCell = (state: string) => state.split('.')[0] ?? null;

export let getActionKey = (actionId: string) => actionId.split(':')[0]!;
