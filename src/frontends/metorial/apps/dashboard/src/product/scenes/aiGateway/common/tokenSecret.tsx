import { Button, Dialog, showModal, Spacer, theme, useCopy } from '@metorial/ui';
import { RiCheckLine, RiFileCopyLine } from '@remixicon/react';
import styled from 'styled-components';
import { GatewayCodeTabs } from './codeTabs';

let Secret = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
  padding: 8px 8px 8px 12px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  background: ${theme.colors.gray100};
  color: ${theme.colors.gray900};
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 13px;
  word-break: break-all;
`;

export let TokenSecret = ({ secret }: { secret: string }) => {
  let { copied, copy } = useCopy(secret);

  return (
    <Secret>
      <span>{secret}</span>
      <Button
        type="button"
        variant="outline"
        size="2"
        iconLeft={copied ? <RiCheckLine /> : <RiFileCopyLine />}
        onClick={() => copy()}
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
    </Secret>
  );
};

export let showTokenSecret = (opts: {
  secret: string;
  tokenName?: string;
  inferenceUrl?: string | null;
  title?: string;
  model?: string;
  onClose?: () => void;
}) =>
  showModal(
    ({ dialogProps, close }) => (
      <Dialog.Wrapper {...dialogProps} width={620}>
        <Dialog.Title>{opts.title ?? 'Token Created'}</Dialog.Title>
        <Dialog.Description>
          {opts.tokenName ? `${opts.tokenName} is ready. ` : ''}Copy it now, you won't be able
          to see it again.
        </Dialog.Description>

        <TokenSecret secret={opts.secret} />

        <GatewayCodeTabs
          token={opts.secret}
          inferenceUrl={opts.inferenceUrl}
          model={opts.model}
        />

        <Spacer height={20} />

        <Dialog.Actions>
          <Button type="button" onClick={close}>
            Done
          </Button>
        </Dialog.Actions>
      </Dialog.Wrapper>
    ),
    { onClose: opts.onClose }
  );
