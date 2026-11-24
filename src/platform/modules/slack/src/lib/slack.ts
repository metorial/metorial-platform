import { WebClient } from '@slack/web-api';

export type SlackClient = WebClient;

export let createSlackClient = (token?: string) =>
  new WebClient(token, {
    retryConfig: { retries: 2, factor: 2, minTimeout: 500, maxTimeout: 4000 }
  });

export let getSlackErrorCode = (error: unknown) => {
  if (error && typeof error == 'object' && 'data' in error) {
    let data = (error as { data?: { error?: string } }).data;
    if (typeof data?.error == 'string') return data.error;
  }

  return null;
};

export let ignoreSlackErrors = async <T>(
  promise: Promise<T>,
  codes: string[]
): Promise<T | null> => {
  try {
    return await promise;
  } catch (error) {
    let code = getSlackErrorCode(error);
    if (code && codes.includes(code)) return null;
    throw error;
  }
};

export let mentionPattern = (botUserId: string) =>
  new RegExp(`<@${botUserId}(\\|[^>]*)?>`, 'g');

export let containsMention = (text: string | undefined, botUserId: string) =>
  !!text && mentionPattern(botUserId).test(text);

export let tsToDate = (ts: string) => new Date(Math.floor(Number(ts) * 1000));
