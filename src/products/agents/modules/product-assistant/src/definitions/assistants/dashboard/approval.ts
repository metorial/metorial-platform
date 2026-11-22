import type { AgentApiOperation } from '@metorial/metorial-api-tools';

export type WriteApprovalMode = 'ask' | 'allow_all';

export let createApprovalPolicy =
  (d: { getWriteApproval: () => WriteApprovalMode }) => (operation: AgentApiOperation) => {
    if (operation.effect == 'read') return false;
    if (operation.effect == 'destructive') return true;

    return d.getWriteApproval() != 'allow_all';
  };

export let resolveWriteApproval = (d: {
  preference: WriteApprovalMode;
  conversationGrant: WriteApprovalMode | null | undefined;
}): WriteApprovalMode =>
  d.preference == 'allow_all' || d.conversationGrant == 'allow_all' ? 'allow_all' : 'ask';
