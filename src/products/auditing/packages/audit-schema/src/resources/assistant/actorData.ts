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

export let assistantFileAuditResource = resource({
  name: 'assistant_file',
  payload: v.typedAny<{
    id: string;
    assistantId: string;
    assistantName: string;
    area: 'workspace' | 'memories';
    path: string;
    byteSize: number;
  }>('assistant_file'),
  presenter: undefined,
  actions: {
    delete: true
  }
});
