import type { AssistantQueuedMessage } from '@metorial/state';
import { Button, theme, Tooltip } from '@metorial/ui';
import { RiCloseLine, RiCornerDownRightLine, RiPencilLine } from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import { ease, fadeUp, IconButton, shadowSmall } from '../primitives';

let Chip = styled.div<{ $enter: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 calc(12px - var(--bleed)) 8px;
  padding: 6px 6px 6px 12px;
  border: 1px solid ${theme.colors.gray350};
  border-radius: 10px;
  font-size: 13px;
  color: ${theme.colors.gray700};
  background: ${theme.colors.background};
  box-shadow: ${shadowSmall};
  animation: ${p => (p.$enter ? fadeUp : 'none')} 0.28s ${ease} both;

  & + & {
    margin-top: -4px;
  }

  & > svg {
    width: 15px;
    height: 15px;
    color: ${theme.colors.gray550};
    flex: none;
  }
`;

let ChipText = styled.span`
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

let ChipLabel = styled.span`
  font-size: 11px;
  color: ${theme.colors.gray600};
  white-space: nowrap;
`;

export let queuedMessageText = (message: AssistantQueuedMessage) =>
  message.message.parts
    .map(part =>
      part.type == 'text'
        ? part.text
        : part.type == 'file'
          ? (part.filename ?? 'File')
          : 'Attachment'
    )
    .join('\n')
    .trim();

let QueuedChip = (p: {
  message: AssistantQueuedMessage;
  index: number;
  asking: boolean;
  compact: boolean;
  onEdit: () => void;
  onSendNow: () => Promise<unknown>;
  onRemove: () => Promise<unknown>;
}) => {
  let [enter] = useState(() => Date.now() - p.message.createdAt.getTime() < 4000);
  let [pending, setPending] = useState<'send' | 'remove' | null>(null);

  let run = async (kind: 'send' | 'remove', action: () => Promise<unknown>) => {
    setPending(kind);
    await action();
    setPending(null);
  };

  return (
    <Chip $enter={enter}>
      <RiCornerDownRightLine />
      <ChipText>{queuedMessageText(p.message)}</ChipText>
      {!p.compact && (
        <ChipLabel>
          {p.index > 0
            ? `Then #${p.index + 1}`
            : p.asking
              ? 'Sends after you answer'
              : 'Sends when done'}
        </ChipLabel>
      )}
      <Tooltip content="Edit">
        <IconButton $size="sm" aria-label="Edit" onClick={p.onEdit} disabled={!!pending}>
          <RiPencilLine />
        </IconButton>
      </Tooltip>
      <Tooltip
        content={
          p.asking ? 'Dismisses the question and sends now' : 'Stops the run and sends now'
        }
      >
        <Button
          size="1"
          variant="ghost"
          onClick={() => void run('send', p.onSendNow)}
          loading={pending == 'send'}
          disabled={pending == 'remove'}
        >
          Send Now
        </Button>
      </Tooltip>
      <Tooltip content="Remove">
        <IconButton
          $size="sm"
          aria-label="Remove"
          onClick={() => void run('remove', p.onRemove)}
          disabled={!!pending}
        >
          <RiCloseLine />
        </IconButton>
      </Tooltip>
    </Chip>
  );
};

export let QueuedMessages = (p: {
  messages: AssistantQueuedMessage[];
  asking: boolean;
  compact: boolean;
  onEdit: (message: AssistantQueuedMessage) => void;
  onSendNow: (message: AssistantQueuedMessage) => Promise<unknown>;
  onRemove: (message: AssistantQueuedMessage) => Promise<unknown>;
}) => (
  <>
    {p.messages.map((message, index) => (
      <QueuedChip
        key={message.id}
        message={message}
        index={index}
        asking={p.asking}
        compact={p.compact}
        onEdit={() => p.onEdit(message)}
        onSendNow={() => p.onSendNow(message)}
        onRemove={() => p.onRemove(message)}
      />
    ))}
  </>
);
