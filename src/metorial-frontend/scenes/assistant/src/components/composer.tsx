import { Button, Error, Select, theme } from '@metorial/ui';
import { RiArrowUpLine, RiAttachment2 } from '@remixicon/react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import styled from 'styled-components';
import { attachmentAccept } from '../lib/attachmentRules';
import type { ComposerAttachment } from '../lib/attachmentUploads';
import {
  ChipRow,
  ComposerAttachmentChip,
  SkillChip,
  type SkillChipItem
} from './attachmentChips';
import { SkillPicker, type PickedSkill } from './skillPicker';
import { AssistantSuggestions } from './suggestions';
import type {
  AssistantModelOption,
  AssistantPermissionControl,
  AssistantSuggestion
} from './types';

let ComposerRoot = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
  margin: 0 auto;
  box-sizing: border-box;
`;

let ComposerCard = styled.div<{ 'data-dragging'?: 'true' | 'false' }>`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  /* background: ${theme.colors.gray100}; */
  border: 1px solid
    ${p => (p['data-dragging'] == 'true' ? theme.colors.gray700 : theme.colors.gray400)};
  border-radius: 12px;
  padding: 14px 14px 10px;
  box-shadow: ${theme.shadows.small};
  transition:
    border-color 120ms ease,
    box-shadow 120ms ease,
    transform 120ms ease;
`;

let ComposerInput = styled(TextareaAutosize)`
  width: 100%;
  box-sizing: border-box;
  min-height: 44px;
  max-height: 132px;
  resize: none;
  border: none;
  outline: none;
  background: transparent;
  color: ${theme.colors.foreground};
  font-size: 14px;
  line-height: 1.6;
  padding: 0 2px;
  overflow: auto;

  &::placeholder {
    color: color-mix(in srgb, ${theme.colors.foreground} 48%, transparent);
  }
`;

let ComposerFooter = styled.div`
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
`;

let FooterLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  flex: 1 1 auto;
  min-width: 0;
`;

let ModelSelectWrap = styled.div`
  width: 100%;
  max-width: 100%;
  min-width: 0;
  max-width: 200px;
`;

let PermissionSelectWrap = styled.div`
  width: 100%;
  min-width: 0;
  max-width: 180px;
`;

let permissionItems = [
  { id: 'ask', label: 'Ask Before Writing' },
  { id: 'allow_all', label: 'Allow All Writes' }
];

let SendButton = styled.button<{ 'data-disabled'?: 'true' | 'false' }>`
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 999px;
  background: ${p =>
    p['data-disabled'] == 'true'
      ? `color-mix(in srgb, ${theme.colors.foreground} 10%, ${theme.colors.background})`
      : theme.colors.foreground};
  color: ${p =>
    p['data-disabled'] == 'true' ? theme.colors.gray700 : theme.colors.background};
  cursor: ${p => (p['data-disabled'] == 'true' ? 'not-allowed' : 'pointer')};
  transition:
    background 120ms ease,
    transform 120ms ease,
    opacity 120ms ease;

  &:hover {
    transform: ${p => (p['data-disabled'] == 'true' ? 'none' : 'translateY(-1px)')};
  }

  &:active {
    transform: ${p => (p['data-disabled'] == 'true' ? 'none' : 'translateY(0) scale(0.98)')};
  }
`;

let ContextStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
`;

let HiddenFileInput = styled.input`
  display: none;
`;

let SuggestionsWrap = styled.div`
  display: flex;
  justify-content: flex-start;
  width: 100%;
  min-width: 0;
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

let hasFiles = (event: React.DragEvent) =>
  Array.from(event.dataTransfer.types).includes('Files');

export let AssistantComposer = (p: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isSubmitting?: boolean;
  disabled?: boolean;
  placeholder?: string;
  selectedModelId?: string;
  modelOptions?: AssistantModelOption[];
  modelSelectorDisabled?: boolean;
  onSelectModel?: (modelId: string) => void;
  suggestions?: AssistantSuggestion[];
  onSelectSuggestion?: (suggestion: AssistantSuggestion) => void;
  submitLabel?: string;
  minRows?: number;
  permission?: AssistantPermissionControl;
  attachments?: AssistantComposerAttachments;
  skills?: AssistantComposerSkills;
}) => {
  let inputRef = useRef<HTMLTextAreaElement | null>(null);
  let fileInputRef = useRef<HTMLInputElement | null>(null);
  let [isDragging, setIsDragging] = useState(false);
  let modelItems = useMemo(
    () =>
      (p.modelOptions ?? []).map(option => ({
        id: option.id,
        label: option.label
      })),
    [p.modelOptions]
  );

  let attachmentItems = p.attachments?.items ?? [];
  let skillItems = p.skills?.selected ?? [];
  let attachedCount = attachmentItems.filter(
    item => item.status == 'ready' || item.status == 'uploaded'
  ).length;
  let isAttachmentPending = attachmentItems.some(
    item =>
      item.status == 'uploading' || item.status == 'registering' || item.status == 'error'
  );
  let canSubmit =
    (!!p.value.trim() || attachedCount > 0) &&
    !isAttachmentPending &&
    !p.isSubmitting &&
    !p.disabled;
  let failedAttachments = attachmentItems.filter(item => item.status == 'error');
  let attachmentErrors = [
    ...failedAttachments.map(item => `${item.name}: ${item.error ?? 'Upload failed.'}`),
    ...(p.attachments?.errors ?? [])
  ];
  let canAttach = !!p.attachments && !p.attachments.disabled && !p.disabled;
  let addFiles = (files: File[]) => {
    if (!canAttach || !files.length) return;
    p.attachments?.onAddFiles(files);
  };
  let selectedModelId = p.selectedModelId ?? p.modelOptions?.[0]?.id;
  let handleSelectSuggestion = (suggestion: AssistantSuggestion) => {
    p.onSelectSuggestion?.(suggestion);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <ComposerRoot>
      <ComposerCard
        data-dragging={isDragging ? 'true' : 'false'}
        onDragOver={event => {
          if (!canAttach || !hasFiles(event)) return;
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={event => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setIsDragging(false);
        }}
        onDrop={event => {
          if (!canAttach || !hasFiles(event)) return;
          event.preventDefault();
          setIsDragging(false);
          addFiles(Array.from(event.dataTransfer.files));
        }}
      >
        {(!!attachmentItems.length || !!skillItems.length || !!attachmentErrors.length) && (
          <ContextStack>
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

            {attachmentErrors.map((message, index) => (
              <Error key={`${index}:${message}`} size={12}>
                {message}
              </Error>
            ))}
          </ContextStack>
        )}

        <ComposerInput
          ref={inputRef}
          value={p.value}
          disabled={p.disabled}
          minRows={p.minRows ?? 1}
          placeholder={p.placeholder ?? 'How can I help you?'}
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
            if (event.key == 'Enter' && !event.shiftKey) {
              event.preventDefault();
              if (canSubmit) p.onSubmit();
            }
          }}
        />

        <ComposerFooter>
          <FooterLeft>
            {p.attachments && (
              <>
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

                <Button
                  type="button"
                  size="1"
                  variant="ghost"
                  disabled={!canAttach}
                  aria-label="Attach Files"
                  title="Attach files or paste an image"
                  iconLeft={<RiAttachment2 />}
                  onClick={() => fileInputRef.current?.click()}
                />
              </>
            )}

            {p.skills && (
              <SkillPicker
                selectedSkillIds={skillItems.map(skill => skill.skillId)}
                disabled={p.skills.disabled || p.disabled}
                onSelect={p.skills.onPick}
              />
            )}

            {!!modelItems.length && (
              <ModelSelectWrap>
                <Select
                  label="Model"
                  hideLabel
                  disabled={p.disabled || p.modelSelectorDisabled}
                  placeholder="Auto"
                  value={selectedModelId}
                  onChange={value => p.onSelectModel?.(value)}
                  items={modelItems}
                />
              </ModelSelectWrap>
            )}

            {p.permission && (
              <PermissionSelectWrap title={p.permission.hint}>
                <Select
                  size="1"
                  label="Write Permissions"
                  hideLabel
                  disabled={p.permission.disabled || !p.permission.onChange}
                  value={p.permission.value}
                  onChange={value =>
                    p.permission?.onChange?.(value == 'allow_all' ? 'allow_all' : 'ask')
                  }
                  items={permissionItems}
                />
              </PermissionSelectWrap>
            )}
          </FooterLeft>

          <SendButton
            type="button"
            data-disabled={canSubmit ? 'false' : 'true'}
            disabled={!canSubmit}
            onClick={p.onSubmit}
            aria-label={p.submitLabel ?? 'Send'}
            title={p.submitLabel ?? 'Send'}
          >
            <RiArrowUpLine size={16} />
          </SendButton>
        </ComposerFooter>
      </ComposerCard>

      {p.skills?.error}

      {!!p.suggestions?.length && p.onSelectSuggestion && (
        <SuggestionsWrap>
          <AssistantSuggestions
            suggestions={p.suggestions}
            disabled={p.disabled || p.isSubmitting}
            onSelect={handleSelectSuggestion}
          />
        </SuggestionsWrap>
      )}
    </ComposerRoot>
  );
};
