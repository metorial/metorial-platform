import { floatingSurface, getFieldFontSize, theme, toast, Tooltip } from '@metorial/ui';
import { RiArrowUpLine, RiCloseLine, RiImageAddLine, RiStopFill } from '@remixicon/react';
import React, { useRef } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import styled from 'styled-components';
import { generateMessageId } from './messages';
import { maxPlaygroundImageBytes, type PlaygroundImage } from './request';

let Dock = styled.div<{ $framed: boolean }>`
  flex-shrink: 0;
  padding: ${p => (p.$framed ? '0 12px 12px' : '0')};
  background: ${theme.colors.background};
`;

let Card = styled.div<{ $disabled: boolean }>`
  ${floatingSurface};
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 10px 8px 14px;
  border-radius: 16px;
  transition: border-color 0.15s ease;

  &:focus-within {
    border-color: ${theme.colors.gray500};
  }

  ${p => (p.$disabled ? `background: ${theme.colors.gray100};` : '')}
`;

let Row = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
`;

let Spacer = styled.div`
  flex: 1;
`;

let Field = styled(TextareaAutosize)`
  width: 100%;
  min-width: 0;
  resize: none;
  padding: 4px 0;
  border: none;
  background: transparent;
  color: ${theme.colors.foreground};
  font: inherit;
  font-size: ${getFieldFontSize('3')};
  line-height: 1.5;
  outline: none;

  &:disabled {
    cursor: not-allowed;
  }

  &::placeholder {
    color: ${theme.colors.gray600};
  }
`;

let IconAction = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: ${theme.colors.gray700};
  cursor: pointer;

  svg {
    width: 18px;
    height: 18px;
  }

  &:hover:not(:disabled) {
    background: ${theme.colors.gray200};
    color: ${theme.colors.gray900};
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
`;

let SendButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: ${theme.colors.gray900};
  color: ${theme.colors.white900};
  cursor: pointer;
  transition:
    background 0.15s ease,
    opacity 0.15s ease;

  svg {
    width: 18px;
    height: 18px;
  }

  &:hover:not(:disabled) {
    background: ${theme.colors.black900};
  }

  &:disabled {
    cursor: not-allowed;
    background: ${theme.colors.gray450};
  }
`;

let Attachments = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

let Attachment = styled.div`
  position: relative;
  width: 52px;
  height: 52px;
  border-radius: 8px;
  border: 1px solid ${theme.colors.gray400};
  overflow: hidden;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  button {
    position: absolute;
    top: 2px;
    right: 2px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: ${theme.colors.gray900};
    color: ${theme.colors.white900};
    cursor: pointer;

    svg {
      width: 12px;
      height: 12px;
    }
  }
`;

let readImage = (file: File) =>
  new Promise<PlaygroundImage>((resolve, reject) => {
    let reader = new FileReader();
    reader.onload = () =>
      resolve({
        id: generateMessageId(),
        name: file.name,
        mediaType: file.type,
        dataUrl: String(reader.result)
      });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export let ChatComposer = ({
  value,
  onChange,
  onSend,
  onStop,
  isStreaming,
  disabled,
  placeholder = 'Send a message…',
  allowImages,
  images,
  onImagesChange,
  extra,
  framed = true
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  disabled?: boolean;
  placeholder?: string;
  allowImages?: boolean;
  images?: PlaygroundImage[];
  onImagesChange?: (images: PlaygroundImage[]) => void;
  extra?: React.ReactNode;
  framed?: boolean;
}) => {
  let fileInput = useRef<HTMLInputElement | null>(null);
  let attached = images ?? [];
  let canSend = !disabled && !isStreaming && (!!value.trim() || attached.length > 0);

  let addFiles = async (files: FileList | null) => {
    let accepted = [...(files ?? [])].filter(file => file.type.startsWith('image/'));
    let tooLarge = accepted.filter(file => file.size > maxPlaygroundImageBytes);
    if (tooLarge.length) toast.error('Images must be 5 MB or smaller.');

    let read = await Promise.all(
      accepted.filter(file => file.size <= maxPlaygroundImageBytes).map(readImage)
    );
    if (read.length) onImagesChange?.([...attached, ...read]);
  };

  return (
    <Dock $framed={framed}>
      <Card $disabled={!!disabled}>
        {attached.length > 0 && (
          <Attachments>
            {attached.map(image => (
              <Attachment key={image.id}>
                <img src={image.dataUrl} alt={image.name} />
                <button
                  type="button"
                  aria-label={`Remove ${image.name}`}
                  onClick={() =>
                    onImagesChange?.(attached.filter(entry => entry.id != image.id))
                  }
                >
                  <RiCloseLine />
                </button>
              </Attachment>
            ))}
          </Attachments>
        )}

        <Field
          value={value}
          minRows={1}
          maxRows={10}
          placeholder={placeholder}
          disabled={disabled}
          onChange={event => onChange(event.target.value)}
          onKeyDown={event => {
            if (event.key != 'Enter' || event.shiftKey || event.nativeEvent.isComposing)
              return;
            event.preventDefault();
            if (canSend) onSend();
          }}
        />

        <Row>
          {allowImages && (
            <>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={event => {
                  addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              <Tooltip content="Attach Image">
                <IconAction
                  type="button"
                  aria-label="Attach Image"
                  disabled={disabled || isStreaming}
                  onClick={() => fileInput.current?.click()}
                >
                  <RiImageAddLine />
                </IconAction>
              </Tooltip>
            </>
          )}

          {extra}

          <Spacer />

          {isStreaming ? (
            <Tooltip content="Stop">
              <SendButton type="button" aria-label="Stop" onClick={onStop}>
                <RiStopFill />
              </SendButton>
            </Tooltip>
          ) : (
            <SendButton type="button" aria-label="Send" disabled={!canSend} onClick={onSend}>
              <RiArrowUpLine />
            </SendButton>
          )}
        </Row>
      </Card>
    </Dock>
  );
};
