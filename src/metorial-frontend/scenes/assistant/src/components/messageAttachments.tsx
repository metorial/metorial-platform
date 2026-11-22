import {
  useAssistantAttachment,
  useCurrentInstance,
  useCurrentOrganization
} from '@metorial/state';
import { Dialog, theme } from '@metorial/ui';
import { RiFileTextLine, RiImageLine } from '@remixicon/react';
import { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { formatBytes } from '../lib/attachmentRules';
import { useAssistantAttachmentScope } from './attachmentContext';
import { AttachmentContentView, toDataUrl } from './attachmentPreview';

export type MessageAttachmentPartData = {
  type: 'attachment';
  attachmentId: string;
  name: string;
  mediaType: string;
  kind: 'text' | 'image';
  size: number;
};

let FileChip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, ${theme.colors.foreground} 12%, transparent);
  background: color-mix(in srgb, ${theme.colors.foreground} 3%, transparent);
  color: ${theme.colors.foreground};
  font-size: 12px;
  font-weight: 500;
  text-align: left;

  &:not(:disabled) {
    cursor: pointer;
  }

  &:not(:disabled):hover {
    background: color-mix(in srgb, ${theme.colors.foreground} 7%, transparent);
  }
`;

let FileChipName = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

let FileChipSize = styled.span`
  flex: 0 0 auto;
  color: color-mix(in srgb, ${theme.colors.foreground} 52%, transparent);
`;

let Thumbnail = styled.button`
  display: block;
  padding: 0;
  border: 1px solid color-mix(in srgb, ${theme.colors.foreground} 12%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, ${theme.colors.foreground} 4%, transparent);
  overflow: hidden;
  cursor: pointer;

  img {
    display: block;
    max-width: 240px;
    max-height: 180px;
    object-fit: cover;
  }
`;

let ThumbnailPlaceholder = styled.div`
  width: 160px;
  height: 110px;
  border-radius: 12px;
  background: color-mix(in srgb, ${theme.colors.foreground} 5%, transparent);
`;

let useIsInView = () => {
  let ref = useRef<HTMLDivElement | null>(null);
  let [isInView, setIsInView] = useState(typeof IntersectionObserver == 'undefined');

  useEffect(() => {
    let node = ref.current;
    if (!node || isInView) return;

    let observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setIsInView(true);
        observer.disconnect();
      }
    });
    observer.observe(node);

    return () => observer.disconnect();
  }, [isInView]);

  return { ref, isInView };
};

let AttachmentPreviewDialog = (p: {
  conversationId: string;
  part: MessageAttachmentPartData;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}) => (
  <Dialog.Wrapper isOpen={p.isOpen} onOpenChange={p.onOpenChange} width={720}>
    <Dialog.Title>{p.part.name}</Dialog.Title>
    <Dialog.Description>{formatBytes(p.part.size)}</Dialog.Description>

    {p.isOpen && (
      <AttachmentContentView
        conversationId={p.conversationId}
        attachmentId={p.part.attachmentId}
        name={p.part.name}
      />
    )}
  </Dialog.Wrapper>
);

let ImageAttachment = (p: { conversationId: string; part: MessageAttachmentPartData }) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let { ref, isInView } = useIsInView();
  let [isOpen, setIsOpen] = useState(false);
  let attachment = useAssistantAttachment(
    organization.data?.id,
    instance.data?.id,
    p.conversationId,
    isInView ? p.part.attachmentId : null
  );
  let content = attachment.data?.content;

  if (attachment.error && !content) {
    return (
      <FileChip type="button" disabled>
        <RiImageLine size={14} />
        <FileChipName>{p.part.name}</FileChipName>
        <FileChipSize>Unavailable</FileChipSize>
      </FileChip>
    );
  }

  return (
    <div ref={ref}>
      {content ? (
        <>
          <Thumbnail
            type="button"
            aria-label={`Preview ${p.part.name}`}
            onClick={() => setIsOpen(true)}
          >
            <img src={toDataUrl(p.part.mediaType, content.data)} alt={p.part.name} />
          </Thumbnail>

          <AttachmentPreviewDialog
            conversationId={p.conversationId}
            part={p.part}
            isOpen={isOpen}
            onOpenChange={setIsOpen}
          />
        </>
      ) : (
        <ThumbnailPlaceholder />
      )}
    </div>
  );
};

let TextAttachment = (p: {
  conversationId: string | null;
  part: MessageAttachmentPartData;
}) => {
  let [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <FileChip
        type="button"
        title={p.part.name}
        disabled={!p.conversationId}
        onClick={() => setIsOpen(true)}
      >
        <RiFileTextLine size={14} />
        <FileChipName>{p.part.name}</FileChipName>
        <FileChipSize>{formatBytes(p.part.size)}</FileChipSize>
      </FileChip>

      {p.conversationId && (
        <AttachmentPreviewDialog
          conversationId={p.conversationId}
          part={p.part}
          isOpen={isOpen}
          onOpenChange={setIsOpen}
        />
      )}
    </>
  );
};

export let MessageAttachmentView = (p: { part: MessageAttachmentPartData }) => {
  let scope = useAssistantAttachmentScope();

  if (p.part.kind == 'image' && scope) {
    return <ImageAttachment conversationId={scope.conversationId} part={p.part} />;
  }

  if (p.part.kind == 'image') {
    return (
      <FileChip type="button" disabled>
        <RiImageLine size={14} />
        <FileChipName>{p.part.name}</FileChipName>
        <FileChipSize>{formatBytes(p.part.size)}</FileChipSize>
      </FileChip>
    );
  }

  return <TextAttachment conversationId={scope?.conversationId ?? null} part={p.part} />;
};
