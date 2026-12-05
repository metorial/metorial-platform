import type {
  DashboardInstanceAiGatewayPlaygroundSessionsCreateBody,
  DashboardInstanceAiGatewayPlaygroundSessionsCreateOutput
} from '@metorial/dashboard-sdk';

export let sessionRenewMarginMs = 2 * 60 * 1000;

export let defaultChatPath = '/v1/chat/completions';

export type PlaygroundSessionParams = DashboardInstanceAiGatewayPlaygroundSessionsCreateBody;

export type PlaygroundSession = {
  token: string;
  expiresAt: Date;
  inferenceUrl: string;
  chatPath: string;
};

let canonicalize = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value != 'object' || value instanceof Date) return value;

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, entry]) => [key, canonicalize(entry)])
  );
};

export let sessionKey = (instanceId: string, params: PlaygroundSessionParams) =>
  JSON.stringify([instanceId, canonicalize(params)]);

export let isSessionUsable = (
  session: Pick<PlaygroundSession, 'expiresAt'> | null | undefined,
  now = Date.now()
) => !!session && new Date(session.expiresAt).getTime() - now > sessionRenewMarginMs;

export let toPlaygroundSession = (
  output: DashboardInstanceAiGatewayPlaygroundSessionsCreateOutput
): PlaygroundSession => ({
  token: output.token,
  expiresAt: new Date(output.expiresAt),
  inferenceUrl: output.inferenceUrl,
  chatPath:
    output.dialects.find(entry => entry.dialect == 'openai_chat')?.path ?? defaultChatPath
});
