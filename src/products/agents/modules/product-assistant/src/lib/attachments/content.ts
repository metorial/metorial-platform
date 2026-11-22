import type { File } from '@metorial/db';
import { fileService } from '@metorial/module-file';
import type { AttachmentContent } from './model';
import { decodeAttachmentText } from './validate';

export let loadAttachmentBytes = async (attachment: {
  file: Pick<File, 'oid' | 'status' | 'storeId'>;
}) => await fileService.downloadFileContent({ file: attachment.file });

export let loadAttachmentContent = async (attachment: {
  kind: 'text' | 'image';
  mediaType: string;
  file: Pick<File, 'oid' | 'status' | 'storeId'>;
}): Promise<AttachmentContent> => {
  let bytes = await loadAttachmentBytes(attachment);

  if (attachment.kind == 'image') {
    return { kind: 'image', mediaType: attachment.mediaType, data: new Uint8Array(bytes) };
  }

  return { kind: 'text', text: decodeAttachmentText(bytes) };
};
