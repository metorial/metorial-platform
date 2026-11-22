import { badRequestError, ServiceError } from '@lowerdeck/error';
import { textFileExtensions } from '@metorial/module-file';
import { attachmentImageMaxBytes, attachmentTextMaxBytes } from './limits';

export type AttachmentContentKind = 'text' | 'image';

export type AttachmentImageMediaType = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';

export type ValidatedAttachmentContent = {
  kind: AttachmentContentKind;
  mediaType: string;
  byteSize: number;
};

let textMediaTypes: Record<string, string> = {
  md: 'text/markdown',
  mdx: 'text/markdown',
  csv: 'text/csv',
  html: 'text/html',
  htm: 'text/html',
  css: 'text/css',
  json: 'application/json',
  xml: 'application/xml',
  yaml: 'application/yaml',
  yml: 'application/yaml'
};

export let getAttachmentExtension = (fileName: string) => {
  let dot = fileName.lastIndexOf('.');
  if (dot < 0) return '';

  return fileName
    .slice(dot + 1)
    .trim()
    .toLowerCase();
};

export let sniffImageMediaType = (bytes: Uint8Array): AttachmentImageMediaType | null => {
  let startsWith = (signature: number[], offset = 0) =>
    bytes.length >= offset + signature.length &&
    signature.every((value, index) => bytes[offset + index] === value);

  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith([0x47, 0x49, 0x46, 0x38, 0x37, 0x61])) return 'image/gif';
  if (startsWith([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])) return 'image/gif';
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }

  return null;
};

let looksLikeSvg = (bytes: Uint8Array) => {
  let head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart().toLowerCase();

  return head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'));
};

export let describeAllowedAttachmentTypes = () =>
  `Allowed types: text files (${[...textFileExtensions].sort().join(', ')}) up to ${
    attachmentTextMaxBytes / 1024
  } KiB, and PNG, JPEG, GIF and WebP images up to ${attachmentImageMaxBytes / 1_000_000} MB.`;

let reject = (message: string): never => {
  throw new ServiceError(
    badRequestError({
      message,
      description: describeAllowedAttachmentTypes()
    })
  );
};

export let decodeAttachmentText = (bytes: Uint8Array) => {
  let text: string;

  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return reject('The file is not valid UTF-8 text.');
  }

  if (text.includes('\u0000'))
    return reject('The file contains NUL bytes, so it is not text.');

  return text;
};

export let validateAttachmentContent = (d: {
  fileName: string;
  bytes: Uint8Array;
}): ValidatedAttachmentContent => {
  let extension = getAttachmentExtension(d.fileName);
  let imageMediaType = sniffImageMediaType(d.bytes);

  if (imageMediaType) {
    if (d.bytes.byteLength > attachmentImageMaxBytes) {
      return reject(
        `The image is ${d.bytes.byteLength} bytes, which is more than the ${
          attachmentImageMaxBytes / 1_000_000
        } MB limit.`
      );
    }

    return { kind: 'image', mediaType: imageMediaType, byteSize: d.bytes.byteLength };
  }

  if (extension == 'svg' || looksLikeSvg(d.bytes)) {
    return reject('SVG images are not supported.');
  }

  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(extension)) {
    return reject(`The file content does not match its .${extension} extension.`);
  }

  if (!textFileExtensions.has(extension)) {
    return reject(
      extension
        ? `Files with the .${extension} extension cannot be attached.`
        : 'Files without an extension cannot be attached.'
    );
  }

  if (d.bytes.byteLength > attachmentTextMaxBytes) {
    return reject(
      `The text file is ${d.bytes.byteLength} bytes, which is more than the ${
        attachmentTextMaxBytes / 1024
      } KiB limit.`
    );
  }

  decodeAttachmentText(d.bytes);

  return {
    kind: 'text',
    mediaType: textMediaTypes[extension] ?? 'text/plain',
    byteSize: d.bytes.byteLength
  };
};

export let assertAttachmentFileSizeBounded = (size: number) => {
  if (size > attachmentImageMaxBytes) {
    reject(
      `The file is ${size} bytes, which is more than the ${
        attachmentImageMaxBytes / 1_000_000
      } MB limit for attachments.`
    );
  }
};
