export let setupClients = [
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
  { id: 'other', label: 'Other Tools' }
] as const;

export type SetupClient = (typeof setupClients)[number]['id'];

export let setupClientIds = setupClients.map(client => client.id);
