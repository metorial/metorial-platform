export type AttachmentKind = 'text' | 'image';

export type AttachmentCandidate = {
  name: string;
  size: number;
  type?: string;
};

export type AttachmentValidation =
  { ok: true; kind: AttachmentKind } | { ok: false; message: string };

export let attachmentLimits = {
  maxTextBytes: 256 * 1024,
  maxImageBytes: 5 * 1024 * 1024,
  maxPerMessage: 10
};

export let textAttachmentExtensions = [
  'bash',
  'c',
  'cjs',
  'cpp',
  'cs',
  'css',
  'csv',
  'env',
  'go',
  'graphql',
  'h',
  'htm',
  'html',
  'java',
  'js',
  'json',
  'jsx',
  'less',
  'log',
  'md',
  'mdx',
  'mjs',
  'php',
  'py',
  'rb',
  'rs',
  'scss',
  'sh',
  'sql',
  'swift',
  'toml',
  'ts',
  'tsx',
  'txt',
  'xml',
  'yaml',
  'yml',
  'zsh'
];

let imageMediaTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

let imageExtensions: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp'
};

export let attachmentAccept = [
  ...imageMediaTypes,
  ...textAttachmentExtensions.map(extension => `.${extension}`)
].join(',');

export let allowedAttachmentTypesMessage =
  'Attach images (PNG, JPEG, GIF, WebP) or text files such as Markdown, JSON, CSV, or source code. PDFs and other binary files are not supported.';

export let formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export let getExtension = (name: string) => {
  let index = name.lastIndexOf('.');
  if (index < 0) return '';

  return name
    .slice(index + 1)
    .trim()
    .toLowerCase();
};

export let validateAttachmentFile = (file: AttachmentCandidate): AttachmentValidation => {
  let extension = getExtension(file.name);
  let type = (file.type ?? '').toLowerCase();

  let isImage = imageMediaTypes.includes(type) || (!type && !!imageExtensions[extension]);
  if (isImage) {
    if (file.size > attachmentLimits.maxImageBytes) {
      return {
        ok: false,
        message: `${file.name} is larger than ${formatBytes(attachmentLimits.maxImageBytes)}.`
      };
    }

    if (!file.size) return { ok: false, message: `${file.name} is empty.` };

    return { ok: true, kind: 'image' };
  }

  if (type.startsWith('image/')) {
    return {
      ok: false,
      message: `${file.name} is not a supported image type. Use PNG, JPEG, GIF, or WebP.`
    };
  }

  if (!textAttachmentExtensions.includes(extension)) {
    return {
      ok: false,
      message: `${file.name} cannot be attached. ${allowedAttachmentTypesMessage}`
    };
  }

  if (file.size > attachmentLimits.maxTextBytes) {
    return {
      ok: false,
      message: `${file.name} is larger than ${formatBytes(attachmentLimits.maxTextBytes)}.`
    };
  }

  if (!file.size) return { ok: false, message: `${file.name} is empty.` };

  return { ok: true, kind: 'text' };
};

export let validateAttachmentBatch = <T extends AttachmentCandidate>(
  files: T[],
  existingCount: number
) => {
  let accepted: { file: T; kind: AttachmentKind }[] = [];
  let errors: string[] = [];

  for (let file of files) {
    let result = validateAttachmentFile(file);

    if (!result.ok) {
      errors.push(result.message);
      continue;
    }

    if (existingCount + accepted.length >= attachmentLimits.maxPerMessage) {
      errors.push(
        `You can attach up to ${attachmentLimits.maxPerMessage} files per message. ${file.name} was not added.`
      );
      continue;
    }

    accepted.push({ file, kind: result.kind });
  }

  return { accepted, errors };
};
