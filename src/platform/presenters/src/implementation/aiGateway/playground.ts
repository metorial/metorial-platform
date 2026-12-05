import { v } from '@lowerdeck/validation';
import { Presenter } from '@metorial/presenter';
import { aiGatewayPlaygroundSessionType } from '../../types';

export let v1AiGatewayPlaygroundSessionPresenter = Presenter.create(
  aiGatewayPlaygroundSessionType
)
  .presenter(async ({ session }) => ({
    object: 'ai_gateway.playground_session' as const,

    token: session.secret,
    expires_at: session.expiresAt,
    inference_url: session.inferenceUrl,
    dialects: session.dialects.map(dialect => ({
      dialect: dialect.dialect,
      path: dialect.path
    })),

    created_at: session.createdAt
  }))
  .schema(
    v.object({
      object: v.literal('ai_gateway.playground_session', {
        description: "String representing the object's type"
      }),

      token: v.string({
        description:
          'A short-lived AI gateway token to send playground requests with, as a bearer token. It is not listed with your tokens, has no limits of its own, and requests made with it are billed and logged with source `playground`.'
      }),
      expires_at: v.date({
        description: 'When the token stops working, 15 minutes after it was created'
      }),
      inference_url: v.string({
        description: 'The base URL of the inference API to send requests to'
      }),
      dialects: v.array(
        v.object({
          dialect: v.enumOf(['openai_chat', 'open_responses', 'anthropic_messages'], {
            description: 'The API format'
          }),
          path: v.enumOf(['/v1/chat/completions', '/v1/responses', '/v1/messages'], {
            description: 'The path to append to inference_url'
          })
        }),
        { description: 'The API formats the inference API accepts and where to send each' }
      ),

      created_at: v.date({ description: 'When the session was created' })
    })
  )
  .build();
