import { Button, getFieldFontSize, theme, toast } from '@metorial/ui';
import { RiCloseLine, RiImageAddLine, RiSendPlane2Line, RiStopFill } from '@remixicon/react';
import React, { useRef } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import styled from 'styled-components';
import { generateMessageId } from './messages';
import { maxPlaygroundImageBytes, type PlaygroundImage } from './request';

let Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-top: 1px solid ${theme.colors.gray400};
  background: ${theme.colors.background};
`;

let Row = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 8px;
`;

let Field = styled(TextareaAutosize)`
  flex: 1;
  min-width: 0;
  resize: none;
  padding: 8px 12px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
  background: ${theme.colors.background};
  color: ${theme.colors.foreground};
  font: inherit;
  font-size: ${getFieldFontSize('3')};
  line-height: 1.45;
  outline: none;

  &:focus {
    border-color: ${theme.colors.gray600};
  }

  &:disabled {
    cursor: not-allowed;
    background: ${theme.colors.gray100};
  }

  &::placeholder {
    color: ${theme.colors.gray600};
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
  extra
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
    <Wrapper>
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
            <Button
              type="button"
              variant="outline"
              size="3"
              iconLeft={<RiImageAddLine />}
              aria-label="Attach Image"
              title="Attach Image"
              disabled={disabled || isStreaming}
              onClick={() => fileInput.current?.click()}
            />
          </>
        )}

        {extra}

        <Field
          value={value}
          minRows={1}
          maxRows={8}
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

        {isStreaming ? (
          <Button
            type="button"
            size="3"
            variant="outline"
            iconLeft={<RiStopFill />}
            onClick={onStop}
          >
            Stop
          </Button>
        ) : (
          <Button
            type="button"
            size="3"
            iconLeft={<RiSendPlane2Line />}
            disabled={!canSend}
            onClick={onSend}
          >
            Send
          </Button>
        )}
      </Row>
    </Wrapper>
  );
};
