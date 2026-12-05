import { useCreateAiGatewayPlaygroundSession } from '@metorial/state';
import { useCallback, useRef, useState } from 'react';
import {
  isSessionUsable,
  type PlaygroundSession,
  type PlaygroundSessionParams,
  sessionKey,
  toPlaygroundSession
} from './sessionKey';

export type PlaygroundSessionFailure = {
  status: number | null;
  code: string | null;
  message: string;
};

export class PlaygroundSessionError extends Error {
  constructor(readonly failure: PlaygroundSessionFailure) {
    super(failure.message);
  }

  get unavailable() {
    return this.failure.status == 412;
  }

  get forbidden() {
    return this.failure.status == 403;
  }
}

export let usePlaygroundSession = (
  instanceId: string | null | undefined,
  params: PlaygroundSessionParams = {}
) => {
  let create = useCreateAiGatewayPlaygroundSession();
  let createRef = useRef(create);
  createRef.current = create;

  let paramsRef = useRef(params);
  paramsRef.current = params;

  // Session tokens are bearer secrets, so they only ever live in memory.
  let sessions = useRef(new Map<string, PlaygroundSession>());
  let pending = useRef(new Map<string, Promise<PlaygroundSession>>());
  let [failure, setFailure] = useState<PlaygroundSessionFailure | null>(null);

  let getSession = useCallback(
    async (opts: { force?: boolean } = {}) => {
      if (!instanceId)
        throw new PlaygroundSessionError({
          status: null,
          code: null,
          message: 'No instance selected.'
        });

      let params = paramsRef.current;
      let key = sessionKey(instanceId, params);
      let cached = sessions.current.get(key);
      if (!opts.force && isSessionUsable(cached)) return cached!;

      let inFlight = pending.current.get(key);
      if (inFlight) return inFlight;

      let mint = (async () => {
        let [output, error] = await createRef.current.mutate({ instanceId, ...params });

        if (!output) {
          let next = {
            status: typeof error?.data?.status == 'number' ? error.data.status : null,
            code: typeof error?.data?.code == 'string' ? error.data.code : null,
            message: error?.data?.message ?? 'Could not start a playground session.'
          };
          setFailure(next);
          throw new PlaygroundSessionError(next);
        }

        let session = toPlaygroundSession(output);
        sessions.current.set(key, session);
        setFailure(null);
        return session;
      })();

      pending.current.set(key, mint);
      try {
        return await mint;
      } finally {
        pending.current.delete(key);
      }
    },
    [instanceId]
  );

  return { getSession, failure, isMinting: create.isLoading };
};

export type PlaygroundSessionManager = ReturnType<typeof usePlaygroundSession>;
