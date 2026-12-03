import type { GetTypeOfPresentable, PresenterContext } from '@metorial/presenter';
import { describe, expect, it, vi } from 'vitest';
import type { sessionEventType, sessionMessageType, toolCallType } from '../../../types';
import {
  dashboardSubspaceSessionEventPresenter,
  v1SubspaceSessionEventPresenter
} from './sessionEvent';
import {
  dashboardSubspaceSessionMessagePresenter,
  v1SubspaceSessionMessagePresenter
} from './sessionMessage';
import { dashboardProviderToolCallPresenter, v1ProviderToolCallPresenter } from './toolCall';

vi.mock('@metorial-subspace/db', () => ({}));

vi.mock('@metorial-subspace/connection-utils', () => ({
  GET_PAYLOAD_LIMIT_BYTES: 1024 * 1024,
  LIST_PAYLOAD_LIMIT_BYTES: 16 * 1024
}));

vi.mock('../../../types', async () => {
  let { PresentableType } = await import('@metorial/presenter');

  return {
    toolCallType: PresentableType.create()('toolCall'),
    sessionMessageType: PresentableType.create()('subspaceSessionMessage'),
    sessionEventType: PresentableType.create()('subspaceSessionEvent'),
    sessionErrorType: PresentableType.create()('subspaceSessionError'),
    sessionParticipantType: PresentableType.create()('subspaceSessionParticipant'),
    sessionConnectionType: PresentableType.create()('subspaceSessionConnection'),
    providerRunType: PresentableType.create()('subspaceProviderRun'),
    sessionWarningType: PresentableType.create()('subspaceSessionWarning')
  };
});

vi.mock('../provider', async () => {
  let { v } = await import('@lowerdeck/validation');

  return {
    v1ProviderToolPresenter: {
      schema: v.any(),
      present: () => ({ run: async () => ({ object: 'provider.tool' }) })
    }
  };
});

let dashboard: PresenterContext = {
  apiVersion: 'mt_2025_01_01_dashboard',
  accessType: 'user_auth_token'
};

let publicApi: PresenterContext = {
  apiVersion: 'mt_2026_01_01_magnetar',
  accessType: 'instance_secret'
};

let consumerApi: PresenterContext = {
  apiVersion: 'mt_2026_04_01_consumer',
  accessType: 'instance_consumer'
};

let fixture = (
  retentionLevel: 'full' | 'intent_only' | 'none',
  operation: string | null,
  rationale: string | null
) => {
  let createdAt = new Date();
  let session = { id: 'ses_intent' };
  let call = {
    id: 'tcl_intent',
    toolKey: 'search_issues',
    tool: {},
    operation,
    rationale,
    createdAt
  };
  let message = {
    id: 'smg_intent',
    type: 'mcp_message',
    status: 'succeeded',
    source: 'client',
    transport: 'mcp',
    methodOrToolKey: call.toolKey,
    retentionLevel,
    session,
    senderParticipant: { type: 'agent', name: 'Release Agent' },
    childMessages: [],
    toolCall: call,
    createdAt
  };

  return {
    toolCall: { ...call, message } as unknown as GetTypeOfPresentable<
      typeof toolCallType
    >['toolCall'],
    sessionMessage: message as unknown as GetTypeOfPresentable<
      typeof sessionMessageType
    >['sessionMessage'],
    sessionEvent: {
      id: 'sev_intent',
      type: 'message_created',
      session,
      message,
      createdAt
    } as unknown as GetTypeOfPresentable<typeof sessionEventType>['sessionEvent']
  };
};

describe('tool call intent', () => {
  it.each(['full', 'intent_only'] as const)(
    'presents retained intent at %s across the dashboard reads',
    async retention => {
      let data = fixture(retention, ' Find checkout regressions ', ' Prepare the review ');
      let intent = { operation: 'Find checkout regressions', rationale: 'Prepare the review' };
      let call = await dashboardProviderToolCallPresenter.present(data, dashboard).run();
      let message = await dashboardSubspaceSessionMessagePresenter
        .present(data, dashboard)
        .run();
      let event = await dashboardSubspaceSessionEventPresenter.present(data, dashboard).run();

      expect(call.intent).toEqual(intent);
      expect(message.tool_call?.intent).toEqual(intent);
      expect(event.message?.tool_call?.intent).toEqual(intent);
      expect(message.input).toMatchObject({ params: { arguments: null } });
    }
  );

  it.each([
    ['full', 'Search issues', null, { operation: 'Search issues', rationale: null }],
    [
      'full',
      '   ',
      'Prepare the review',
      { operation: null, rationale: 'Prepare the review' }
    ],
    ['full', '   ', null, null],
    ['none', 'Search issues', 'Prepare the review', null]
  ] as const)(
    'handles partial or withheld intent at %s',
    async (retention, operation, rationale, intent) => {
      let data = fixture(retention, operation, rationale);
      let call = await dashboardProviderToolCallPresenter.present(data, dashboard).run();

      expect(call.intent).toEqual(intent);
    }
  );

  it('bounds long values at a Unicode character boundary', async () => {
    let prefix = 'a'.repeat(1022);
    let data = fixture('full', `${prefix}🚀extra`, null);
    let call = await dashboardProviderToolCallPresenter.present(data, dashboard).run();

    expect(call.intent?.operation).toBe(`${prefix}…`);
  });

  it('keeps intent out of public and consumer tool call reads', async () => {
    let data = fixture('full', 'Search issues', 'Prepare the review');
    let publicCall = await v1ProviderToolCallPresenter.present(data, publicApi).run();
    let consumerCall = await v1ProviderToolCallPresenter.present(data, consumerApi).run();
    let publicMessage = await v1SubspaceSessionMessagePresenter.present(data, publicApi).run();
    let publicEvent = await v1SubspaceSessionEventPresenter.present(data, publicApi).run();

    expect(publicCall).not.toHaveProperty('intent');
    expect(consumerCall).not.toHaveProperty('intent');
    expect(publicMessage.tool_call).not.toHaveProperty('intent');
    expect(publicEvent.message?.tool_call).not.toHaveProperty('intent');
  });
});
