import { posix as path } from 'node:path';
import { attachmentMountRoot, attachmentNameMaxLength } from './limits';

let invalidCharacterPattern = /[\u0000-\u001f\u007f\\/]/g;

let splitExtension = (name: string) => {
  let dot = name.lastIndexOf('.');
  if (dot <= 0) return { base: name, extension: '' };

  return { base: name.slice(0, dot), extension: name.slice(dot) };
};

let truncateName = (name: string) => {
  if (name.length <= attachmentNameMaxLength) return name;

  let { base, extension } = splitExtension(name);
  if (extension.length >= attachmentNameMaxLength)
    return name.slice(0, attachmentNameMaxLength);

  return base.slice(0, attachmentNameMaxLength - extension.length) + extension;
};

export let normalizeAttachmentName = (value: string) => {
  let segments = value.split(/[\\/]/);
  let last = segments[segments.length - 1] ?? '';
  let cleaned = last.replace(invalidCharacterPattern, '_').trim();
  let normalized = path.normalize(`/${cleaned}`).slice(1);

  if (!normalized || normalized == '.' || normalized == '..') return 'attachment';

  return truncateName(normalized);
};

export let dedupeAttachmentName = (name: string, taken: Iterable<string>) => {
  let takenNames = new Set(taken);
  if (!takenNames.has(name)) return name;

  let { base, extension } = splitExtension(name);
  let suffix = 2;

  while (true) {
    let marker = `-${suffix}`;
    let candidate = truncateName(
      base.slice(0, Math.max(1, attachmentNameMaxLength - extension.length - marker.length)) +
        marker +
        extension
    );
    if (!takenNames.has(candidate)) return candidate;

    suffix += 1;
  }
};

export let attachmentMountPath = (name: string) => `${attachmentMountRoot}/${name}`;
