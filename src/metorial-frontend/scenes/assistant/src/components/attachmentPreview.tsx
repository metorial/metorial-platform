import { renderWithLoader } from '@metorial/data-hooks';
import {
  useAssistantAttachment,
  useCurrentInstance,
  useCurrentOrganization
} from '@metorial/state';
import { Text } from '@metorial/ui';
import styled from 'styled-components';
import { getCodeLanguage, JsonBlock } from './tools/shared';

let PreviewImage = styled.img`
  display: block;
  max-width: 100%;
  max-height: 70vh;
  margin: 0 auto;
  border-radius: 10px;
  object-fit: contain;
`;

export let toDataUrl = (mediaType: string, base64: string) =>
  `data:${mediaType};base64,${base64}`;

export let FileContentPreview = (p: {
  name: string;
  kind: 'text' | 'image';
  mediaType: string;
  content: { data: string } | null | undefined;
}) => {
  if (!p.content) return <Text size="2">No preview is available for this file.</Text>;

  if (p.kind == 'image') {
    return <PreviewImage src={toDataUrl(p.mediaType, p.content.data)} alt={p.name} />;
  }

  return <JsonBlock value={p.content.data} language={getCodeLanguage(p.name)} lineNumbers />;
};

export let AttachmentContentView = (p: {
  conversationId: string;
  attachmentId: string;
  name: string;
}) => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let attachment = useAssistantAttachment(
    organization.data?.id,
    instance.data?.id,
    p.conversationId,
    p.attachmentId
  );

  return renderWithLoader({ attachment })(({ attachment }) => (
    <FileContentPreview
      name={p.name}
      kind={attachment.data.kind}
      mediaType={attachment.data.mediaType}
      content={attachment.data.content}
    />
  ));
};
