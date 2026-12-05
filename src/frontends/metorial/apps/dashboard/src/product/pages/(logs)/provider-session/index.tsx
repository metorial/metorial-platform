import { renderWithLoader } from '@metorial/data-hooks';
import { useCurrentInstance, useSession, useSessionMessage } from '@metorial/state';
import { theme } from '@metorial/ui';
import { useParams, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { Message } from '../../../scenes/sessionMessages';
import { SessionTracingScene } from '../../../scenes/sessionTracing';

let FocusedCall = styled.div`
  overflow: auto;
  padding: 16px;
  background: ${theme.colors.gray100};
`;

export let ProviderSessionLogsPage = () => {
  let instance = useCurrentInstance();
  let { sessionId } = useParams();
  let [searchParams] = useSearchParams();
  let session = useSession(instance.data?.id, sessionId);
  let initialConnectionId = searchParams.get('connection_id');
  let focusedItemId = searchParams.get('message_id') ?? null;
  let resolveFocusedCall =
    !initialConnectionId && !!focusedItemId && searchParams.has('tool_call_id');
  let focusedMessage = useSessionMessage(
    instance.data?.id,
    resolveFocusedCall ? focusedItemId : null
  );

  return renderWithLoader({ session, ...(resolveFocusedCall ? { focusedMessage } : {}) })(
    ({ session }) => {
      let message =
        focusedMessage.data?.sessionId === session.data.id ? focusedMessage.data : null;
      if (message?.toolCall && !message.connectionId) {
        return (
          <FocusedCall>
            <Message message={message} aggregatedMessages={new Map()} deferMount={false} />
          </FocusedCall>
        );
      }

      return (
        <SessionTracingScene
          session={session.data}
          initialConnectionId={initialConnectionId ?? message?.connectionId}
          focusedItemId={focusedItemId}
        />
      );
    }
  );
};

export let ProviderSessionLogs = SessionTracingScene;
