import { v } from '@lowerdeck/validation';
import { resource } from '../../_lib/resource';

export let assistantPreferenceAuditResource = resource({
  name: 'assistant_preference',
  payload: v.typedAny<{
    assistantId: string;
    assistantName: string;
    writeApproval: 'ask' | 'allow_all';
  }>('assistant_preference'),
  presenter: undefined,
  actions: {
    update: true
  }
});
