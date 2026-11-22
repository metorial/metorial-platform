import { Spinner, theme, Tooltip } from '@metorial/ui';
import {
  RiCloseLine,
  RiErrorWarningLine,
  RiFileTextLine,
  RiImageLine,
  RiSparkling2Line
} from '@remixicon/react';
import styled from 'styled-components';
import { formatBytes } from '../lib/attachmentRules';
import type { ComposerAttachment } from '../lib/attachmentUploads';

export let ChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
`;

export let Chip = styled.div<{ 'data-tone'?: 'default' | 'error' | 'muted' }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 240px;
  min-height: 28px;
  padding: 0 4px 0 9px;
  box-sizing: border-box;
  border-radius: 999px;
  border: 1px solid
    ${p =>
      p['data-tone'] == 'error'
        ? `color-mix(in srgb, ${theme.colors.red800} 45%, transparent)`
        : `color-mix(in srgb, ${theme.colors.foreground} 12%, transparent)`};
  background: color-mix(in srgb, ${theme.colors.foreground} 3%, transparent);
  color: ${p =>
    p['data-tone'] == 'error'
      ? theme.colors.red800
      : p['data-tone'] == 'muted'
        ? `color-mix(in srgb, ${theme.colors.foreground} 48%, transparent)`
        : theme.colors.foreground};
  font-size: 12px;
  font-weight: 500;
  opacity: ${p => (p['data-tone'] == 'muted' ? 0.75 : 1)};
`;

let ChipIcon = styled.span`
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
`;

let ChipLabel = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

let ChipMeta = styled.span`
  flex: 0 0 auto;
  color: color-mix(in srgb, ${theme.colors.foreground} 52%, transparent);
  font-variant-numeric: tabular-nums;
`;

let ChipRemove = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  opacity: 0.6;

  &:hover {
    opacity: 1;
    background: color-mix(in srgb, ${theme.colors.foreground} 8%, transparent);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.3;
  }
`;

let getStatusLabel = (item: ComposerAttachment) => {
  if (item.status == 'uploading') return `${Math.round(item.progress * 100)}%`;
  if (item.status == 'registering') return 'Attaching';
  if (item.status == 'error') return 'Failed';
  return formatBytes(item.size);
};

export let ComposerAttachmentChip = (p: {
  item: ComposerAttachment;
  onRemove: (localId: string) => void;
}) => {
  let isBusy = p.item.status == 'uploading' || p.item.status == 'registering';

  return (
    <Chip data-tone={p.item.status == 'error' ? 'error' : 'default'} title={p.item.name}>
      <ChipIcon>
        {isBusy ? (
          <Spinner size={12} />
        ) : p.item.status == 'error' ? (
          <RiErrorWarningLine size={14} />
        ) : p.item.kind == 'image' ? (
          <RiImageLine size={14} />
        ) : (
          <RiFileTextLine size={14} />
        )}
      </ChipIcon>

      <ChipLabel>{p.item.name}</ChipLabel>

      <ChipMeta>{getStatusLabel(p.item)}</ChipMeta>

      <ChipRemove
        type="button"
        aria-label={`Remove ${p.item.name}`}
        onClick={() => p.onRemove(p.item.localId)}
      >
        <RiCloseLine size={14} />
      </ChipRemove>
    </Chip>
  );
};

export type SkillChipItem = {
  skillId: string;
  name: string;
  available: boolean;
};

export let unavailableSkillHint =
  'You can no longer access this skill, or it was deleted. The agent skips it until access is restored.';

export let SkillChip = (p: {
  skill: SkillChipItem;
  disabled?: boolean;
  onRemove?: (skillId: string) => void;
}) => {
  let chip = (
    <Chip data-tone={p.skill.available ? 'default' : 'muted'}>
      <ChipIcon>
        <RiSparkling2Line size={14} />
      </ChipIcon>

      <ChipLabel>{p.skill.name}</ChipLabel>

      {p.onRemove ? (
        <ChipRemove
          type="button"
          disabled={p.disabled}
          aria-label={`Remove skill ${p.skill.name}`}
          onClick={() => p.onRemove?.(p.skill.skillId)}
        >
          <RiCloseLine size={14} />
        </ChipRemove>
      ) : (
        <span style={{ width: 5 }} />
      )}
    </Chip>
  );

  if (p.skill.available) return chip;

  return (
    <Tooltip content={unavailableSkillHint} side="top">
      {chip}
    </Tooltip>
  );
};
