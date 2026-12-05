import { CodeBlock } from '@metorial/code';
import { Button, Dialog, Flex, InlineCopy, showModal, Text, theme } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';
import { GatewayCodeTabs } from '../common/codeTabs';
import { shortenDataUrls } from './request';

let BodyFrame = styled.div`
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.gray100};
  overflow: hidden;
`;

let BodyHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 8px 8px 12px;
  border-bottom: 1px solid ${theme.colors.gray300};
  background: ${theme.colors.background};
`;

let BodyContent = styled.div`
  max-height: 320px;
  padding: 12px 16px;
  overflow: auto;
  font-size: 13px;
`;

export let showPlaygroundCode = (opts: {
  model: string;
  metadata?: Record<string, string> | null;
  body: Record<string, unknown>;
  inferenceUrl?: string | null;
}) => {
  let body = JSON.stringify(shortenDataUrls(opts.body), null, 2);

  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={760}>
      <Dialog.Title>View Code</Dialog.Title>
      <Dialog.Description>
        Send the same request from your app with a gateway token. The request body below has
        the current conversation and parameters.
      </Dialog.Description>

      <Flex direction="column" gap={16}>
        <GatewayCodeTabs
          inferenceUrl={opts.inferenceUrl}
          model={opts.model}
          metadata={opts.metadata ?? null}
        />

        <BodyFrame>
          <BodyHeader>
            <Text size="1" weight="strong">
              Request Body
            </Text>
            <InlineCopy value={body} tooltip="Copy Request Body" />
          </BodyHeader>
          <BodyContent>
            <CodeBlock code={body} language="json" variant="seamless" />
          </BodyContent>
        </BodyFrame>
      </Flex>

      <Dialog.Actions>
        <Button type="button" variant="outline" onClick={close}>
          Done
        </Button>
      </Dialog.Actions>
    </Dialog.Wrapper>
  ));
};
