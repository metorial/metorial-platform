import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { sessionEventType, sessionMessageType } from '../../../types';
import { v1ProviderRunPresenter } from './providerRun';
import { v1SessionConnectionPresenter } from './sessionConnection';
import { v1SessionErrorPresenter } from './sessionError';
import {
  dashboardSubspaceSessionMessagePresenter,
  v1SubspaceSessionMessagePresenter
} from './sessionMessage';
import { v1SessionWarningPresenter } from './sessionWarning';

let createSessionEventPresenter = <Message extends {}>(
  messagePresenter: Presenter<typeof sessionMessageType, Message>
) =>
  Presenter.create(sessionEventType)
    .presenter(async ({ sessionEvent }, opts) => ({
      object: 'session.event' as const,

      id: sessionEvent.id,
      type: sessionEvent.type,

      connection: sessionEvent.connection
        ? await v1SessionConnectionPresenter
            .present({ sessionConnection: sessionEvent.connection }, opts)
            .run()
        : null,

      provider_run: sessionEvent.providerRun
        ? await v1ProviderRunPresenter
            .present({ providerRun: sessionEvent.providerRun }, opts)
            .run()
        : null,

      message: sessionEvent.message
        ? await messagePresenter.present({ sessionMessage: sessionEvent.message }, opts).run()
        : null,

      error: sessionEvent.error
        ? await v1SessionErrorPresenter
            .present({ sessionError: sessionEvent.error }, opts)
            .run()
        : null,

      warning: sessionEvent.warning
        ? await v1SessionWarningPresenter
            .present({ sessionWarning: sessionEvent.warning }, opts)
            .run()
        : null,

      session_id: sessionEvent.session.id,

      created_at: sessionEvent.createdAt
    }))
    .schema(
      v.object({
        object: v.literal('session.event', {
          description: 'String representing the object’s type.'
        }),
        id: v.string({
          name: 'id',
          description: 'Unique ID.',
          examples: ['sev_8hJkLmNpQrStUvWx']
        }),
        type: v.enumOf(
          [
            'session_created',
            'session_started',
            'provider_run_started',
            'provider_run_stopped',
            'message_created',
            'message_processed',
            'connection_created',
            'connection_connected',
            'connection_disconnected',
            'connection_disabled',
            'error_occurred',
            'warning_occurred'
          ] as const,
          {
            name: 'type',
            description: 'What happened in the session.'
          }
        ),
        session_id: v.string({
          name: 'session_id',
          description: 'Session the event belongs to.',
          examples: ['ses_4dEfGhJkLmNpQrSt']
        }),
        connection: v.nullable(v1SessionConnectionPresenter.schema),
        provider_run: v.nullable(v1ProviderRunPresenter.schema),
        message: v.nullable(messagePresenter.schema),
        error: v.nullable(v1SessionErrorPresenter.schema),
        warning: v.nullable(v1SessionWarningPresenter.schema),
        created_at: v.date({
          name: 'created_at',
          description: 'Creation time.',
          examples: [new Date('2025-09-15T10:30:00Z')]
        })
      }) as any
    )
    .build();

export let v1SubspaceSessionEventPresenter = createSessionEventPresenter(
  v1SubspaceSessionMessagePresenter
);

export let dashboardSubspaceSessionEventPresenter = createSessionEventPresenter(
  dashboardSubspaceSessionMessagePresenter
);
