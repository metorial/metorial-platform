import { Menu, theme, Tooltip } from '@metorial/ui';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowUpLine,
  RiAttachment2,
  RiCheckLine,
  RiShieldCheckLine,
  RiShieldLine,
  RiSparkling2Line
} from '@remixicon/react';
import React, { forwardRef, useRef, useState, type ReactNode } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import styled from 'styled-components';
import { attachmentAccept } from '../../lib/attachmentRules';
import type { ComposerAttachment } from '../../lib/attachmentUploads';
import { AgentOrb, type AgentOrbState, type AgentOrbVariant } from '../agentOrb';
import {
  ChipRow,
  ComposerAttachmentChip,
  SkillChip,
  type SkillChipItem
} from '../attachmentChips';
import { IconButton, shadowMedium } from '../primitives';
import { SkillSearch, type PickedSkill } from '../skillPicker';
import type {
  AssistantModelOption,
  AssistantPermissionControl,
  AssistantPermissionMode
} from '../types';

let ComposerRoot = styled.div<{ $dragging: boolean }>`
  position: relative;
  border: 1px solid ${p => (p.$dragging ? theme.colors.gray700 : theme.colors.gray400)};
  border-radius: 14px;
  background: ${theme.colors.background};
  box-shadow: ${shadowMedium};
  padding: 12px calc(var(--bleed) - 1px) 8px;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;

  &:focus-within {
    border-color: ${theme.colors.gray550};
  }
`;

let DropHint = styled.div`
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  border-radius: 13px;
  background: color-mix(in srgb, ${theme.colors.background} 88%, transparent);
  font-size: 13px;
  color: ${theme.colors.gray700};
  pointer-events: none;
  z-index: 1;
`;

let Context = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: -2px 0 10px;
`;

let ContextError = styled.div`
  font-size: 12px;
  color: ${theme.colors.red900};
`;

let SkillSearchWrap = styled.div`
  max-width: 320px;
`;

let Input = styled(TextareaAutosize)`
  width: 100%;
  border: 0;
  outline: 0;
  resize: none;
  background: transparent;
  font: inherit;
  font-size: 14px;
  line-height: 1.55;
  min-height: 24px;
  padding: 0;
  display: block;
  color: ${theme.colors.foreground};

  &::placeholder {
    color: ${theme.colors.gray600};
  }
`;

let Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 10px -4px 0 -6px;
`;

let FooterLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
`;

let AgentChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 8px 0 4px;
  border-radius: 7px;
  font-size: 12.5px;
  color: ${theme.colors.gray800};
  font-weight: 500;
  white-space: nowrap;
`;

let PillButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 6px 0 8px;
  border-radius: 7px;
  border: 0;
  background: none;
  font: inherit;
  font-size: 12.5px;
  color: ${theme.colors.gray700};
  white-space: nowrap;
  cursor: pointer;
  min-width: 0;

  span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  svg {
    width: 14px;
    height: 14px;
    color: ${theme.colors.gray600};
    flex: none;
  }

  &:hover:not(:disabled) {
    background: ${theme.colors.gray250};
  }

  &:disabled {
    cursor: default;
    opacity: 0.6;
  }
`;

let SendButton = styled.button`
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: 0;
  padding: 0;
  cursor: pointer;
  background: ${theme.colors.gray900};
  color: white;
  flex: none;
  transition:
    transform 0.12s,
    background 0.12s;

  svg {
    width: 16px;
    height: 16px;
  }

  &:hover:not(:disabled) {
    transform: translateY(-1px);
  }

  &:disabled {
    background: ${theme.colors.gray300};
    color: ${theme.colors.gray600};
    cursor: not-allowed;
  }
`;

let StopSquare = styled.span`
  width: 10px;
  height: 10px;
  border-radius: 2px;
  background: white;
`;

let HiddenFileInput = styled.input`
  display: none;
`;

export type AssistantComposerAttachments = {
  items: ComposerAttachment[];
  errors: string[];
  onAddFiles: (files: File[]) => void;
  onRemove: (localId: string) => void;
  onDismissErrors?: () => void;
  disabled?: boolean;
};

export type AssistantComposerSkills = {
  selected: SkillChipItem[];
  onPick: (skill: PickedSkill) => void;
  onRemove: (skillId: string) => void;
  disabled?: boolean;
  error?: ReactNode;
};

let ModelPicker = forwardRef<
  HTMLButtonElement,
  {
    options: AssistantModelOption[];
    selectedModelId?: string;
    disabled?: boolean;
    onSelect: (id: string) => void;
  }
>((p, ref) => {
  let selected = p.options.find(option => option.id == p.selectedModelId) ?? p.options[0];
  if (!selected) return null;

  return (
    <Menu
      ref={ref}
      items={p.options.map(option => ({
        id: option.id,
        label: option.label,
        description: option.description ?? undefined,
        icon: option.id == selected.id ? <RiCheckLine size={14} /> : <span />
      }))}
      onItemClick={p.onSelect}
      disabled={p.disabled}
    >
      <PillButton type="button" disabled={p.disabled}>
        <span>{selected.label}</span>
        <RiArrowDownSLine />
      </PillButton>
    </Menu>
  );
});

let permissionOptions: { id: AssistantPermissionMode; label: string; description: string }[] =
  [
    {
      id: 'ask',
      label: 'Ask before writing',
      description: 'Approve each change the agent makes'
    },
    {
      id: 'allow_all',
      label: 'Allow all writes',
      description: 'The agent makes changes without asking'
    }
  ];

let PermissionPicker = (p: { permission: AssistantPermissionControl }) => {
  let selected =
    permissionOptions.find(option => option.id == p.permission.value) ?? permissionOptions[0]!;
  let disabled = p.permission.disabled || !p.permission.onChange;
  let Icon = selected.id == 'allow_all' ? RiShieldLine : RiShieldCheckLine;

  let pill = (
    <PillButton type="button" disabled={disabled}>
      <Icon />
      <span>{selected.label}</span>
      {!disabled && <RiArrowDownSLine />}
    </PillButton>
  );

  if (disabled) {
    return p.permission.hint ? <Tooltip content={p.permission.hint}>{pill}</Tooltip> : pill;
  }

  return (
    <Menu
      items={permissionOptions.map(option => ({
        id: option.id,
        label: option.label,
        description: option.description,
        icon: option.id == selected.id ? <RiCheckLine size={14} /> : <span />
      }))}
      onItemClick={id => p.permission.onChange?.(id == 'allow_all' ? 'allow_all' : 'ask')}
    >
      {pill}
    </Menu>
  );
};

let hasFiles = (event: React.DragEvent) =>
  Array.from(event.dataTransfer.types).includes('Files');

export type ComposerMode = 'idle' | 'empty' | 'running' | 'asking';

export let Composer = forwardRef<
  HTMLTextAreaElement,
  {
    value: string;
    onChange: (value: string) => void;
    mode: ComposerMode;
    submitting: boolean;
    stopping: boolean;
    onSend: () => void;
    onStop: () => void;
    agentName: string;
    agentSlug: string;
    orbVariant: AgentOrbVariant;
    orbState: AgentOrbState;
    modelOptions: AssistantModelOption[];
    selectedModelId?: string;
    onSelectModel: (id: string) => void;
    modelSelectorDisabled?: boolean;
    placeholder?: string;
    attachments?: AssistantComposerAttachments;
    skills?: AssistantComposerSkills;
    permission?: AssistantPermissionControl;
    allowQueue?: boolean;
    footerExtra?: ReactNode;
  }
>((p, ref) => {
  let fileInputRef = useRef<HTMLInputElement | null>(null);
  let [dragging, setDragging] = useState(false);
  let [searchingSkills, setSearchingSkills] = useState(false);

  let attachmentItems = p.attachments?.items ?? [];
  let skillItems = p.skills?.selected ?? [];
  let readyAttachments = attachmentItems.filter(
    item => item.status == 'ready' || item.status == 'uploaded'
  ).length;
  let attachmentsPending = attachmentItems.some(
    item =>
      item.status == 'uploading' || item.status == 'registering' || item.status == 'error'
  );
  let attachmentErrors = [
    ...attachmentItems
      .filter(item => item.status == 'error')
      .map(item => `${item.name}: ${item.error ?? 'Upload failed.'}`),
    ...(p.attachments?.errors ?? [])
  ];

  let canAttach = !!p.attachments && !p.attachments.disabled;
  let canPickSkill = !!p.skills && !p.skills.disabled;
  let hasText = !!p.value.trim();
  let hasContent = hasText || readyAttachments > 0;
  let queueable = p.allowQueue ?? true;
  let blocked = !queueable && p.mode == 'running';
  let canSend = hasContent && !attachmentsPending && !p.submitting && !blocked;

  let placeholder =
    p.placeholder ??
    (p.mode == 'asking'
      ? 'Write a message — it sends after you answer…'
      : p.mode == 'running'
        ? 'Queue a follow-up…'
        : p.mode == 'idle'
          ? 'Ask a follow-up…'
          : 'How can I help you?');

  let showStop = p.mode == 'running' && (!hasContent || !queueable);
  let sendLabel = showStop
    ? 'Stop'
    : p.mode == 'running' || p.mode == 'asking'
      ? 'Queue Follow-up'
      : 'Send';
  let sendDisabled = showStop ? p.stopping : !canSend;

  let trigger = () => {
    if (showStop) p.onStop();
    else if (canSend) p.onSend();
  };

  let addFiles = (files: File[]) => {
    if (!canAttach || !files.length) return;
    p.attachments?.onAddFiles(files);
  };

  let addMenu = [
    ...(canAttach
      ? [{ id: 'files', label: 'Upload files', icon: <RiAttachment2 size={14} /> }]
      : []),
    ...(canPickSkill
      ? [{ id: 'skill', label: 'Attach a skill', icon: <RiSparkling2Line size={14} /> }]
      : [])
  ];

  let onAddItem = (id: string) => {
    if (id == 'files') fileInputRef.current?.click();
    if (id == 'skill') setSearchingSkills(true);
  };

  let showContext =
    !!attachmentItems.length ||
    !!skillItems.length ||
    !!attachmentErrors.length ||
    searchingSkills ||
    !!p.skills?.error;

  return (
    <ComposerRoot
      $dragging={dragging}
      onDragOver={event => {
        if (!canAttach || !hasFiles(event)) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={event => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        setDragging(false);
      }}
      onDrop={event => {
        if (!canAttach || !hasFiles(event)) return;
        event.preventDefault();
        setDragging(false);
        addFiles(Array.from(event.dataTransfer.files));
      }}
    >
      {dragging && <DropHint>Drop files to attach</DropHint>}

      {showContext && (
        <Context>
          {(!!attachmentItems.length || !!skillItems.length) && (
            <ChipRow>
              {skillItems.map(skill => (
                <SkillChip
                  key={skill.skillId}
                  skill={skill}
                  disabled={p.skills?.disabled}
                  onRemove={p.skills?.onRemove}
                />
              ))}
              {attachmentItems.map(item => (
                <ComposerAttachmentChip
                  key={item.localId}
                  item={item}
                  onRemove={p.attachments!.onRemove}
                />
              ))}
            </ChipRow>
          )}

          {searchingSkills && p.skills && (
            <SkillSearchWrap>
              <SkillSearch
                selectedSkillIds={skillItems.map(skill => skill.skillId)}
                disabled={p.skills.disabled}
                onSelect={p.skills.onPick}
                onClose={() => setSearchingSkills(false)}
              />
            </SkillSearchWrap>
          )}

          {attachmentErrors.map((message, index) => (
            <ContextError key={`${index}:${message}`}>{message}</ContextError>
          ))}
          {p.skills?.error}
        </Context>
      )}

      <Input
        ref={ref}
        value={p.value}
        minRows={1}
        maxRows={7}
        placeholder={placeholder}
        onChange={event => p.onChange(event.currentTarget.value)}
        onPaste={event => {
          if (!canAttach) return;
          let images = Array.from(event.clipboardData.files).filter(file =>
            file.type.startsWith('image/')
          );
          if (!images.length) return;
          event.preventDefault();
          addFiles(images);
        }}
        onKeyDown={event => {
          if (event.key == 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (canSend) p.onSend();
          }
        }}
      />

      <Footer>
        <FooterLeft>
          {p.attachments && (
            <HiddenFileInput
              ref={fileInputRef}
              type="file"
              multiple
              accept={attachmentAccept}
              onChange={event => {
                addFiles(Array.from(event.currentTarget.files ?? []));
                event.currentTarget.value = '';
              }}
            />
          )}

          {addMenu.length > 0 && (
            <Menu items={addMenu} onItemClick={onAddItem}>
              <IconButton type="button" aria-label="Add Context">
                <RiAddLine />
              </IconButton>
            </Menu>
          )}

          <AgentChip>
            <AgentOrb
              size={16}
              state={p.orbState}
              variant={p.orbVariant}
              assistantSlug={p.agentSlug}
            />
            {p.agentName}
          </AgentChip>
          <ModelPicker
            options={p.modelOptions}
            selectedModelId={p.selectedModelId}
            disabled={p.modelSelectorDisabled}
            onSelect={p.onSelectModel}
          />
          {p.permission && <PermissionPicker permission={p.permission} />}
          {p.footerExtra}
        </FooterLeft>

        <Tooltip content={sendLabel}>
          <SendButton
            type="button"
            aria-label={sendLabel}
            disabled={sendDisabled}
            onClick={trigger}
          >
            {showStop ? <StopSquare /> : <RiArrowUpLine />}
          </SendButton>
        </Tooltip>
      </Footer>
    </ComposerRoot>
  );
});
