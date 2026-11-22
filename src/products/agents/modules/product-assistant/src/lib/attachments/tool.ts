import { jsonSchema, tool } from 'ai';
import { attachmentReferencePart } from './model';
import type { AttachmentMountEntry } from './mount';

type ViewAttachmentInput = { name: string };

let findEntry = (entries: AttachmentMountEntry[], name: string) =>
  entries.find(entry => entry.name == name || entry.path == name);

export let viewAttachmentToolName = 'view_attachment';

export let createViewAttachmentTool = (d: {
  entries: AttachmentMountEntry[];
  loadImage: (name: string) => Promise<{ mediaType: string; data: Uint8Array }>;
}) =>
  tool({
    description:
      'Look at an image the user attached to this conversation. Use it to see an image again, for example after earlier turns were summarized. Text attachments are files under /attachments, read them with the shell tools.',
    inputSchema: jsonSchema<ViewAttachmentInput>({
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'The attachment name, as listed in /attachments.'
        }
      },
      required: ['name'],
      additionalProperties: false
    }),
    execute: async ({ name }) => {
      let entry = findEntry(d.entries, name);
      if (!entry) {
        throw new Error(
          `Attachment "${name}" not found. Attached images: ${
            d.entries
              .filter(item => item.kind == 'image')
              .map(item => item.name)
              .join(', ') || 'none'
          }`
        );
      }
      if (entry.kind != 'image') {
        throw new Error(
          `"${entry.name}" is a text file. Read ${entry.path} with the shell tools.`
        );
      }

      return { name: entry.name, mediaType: entry.mediaType, size: entry.size };
    },
    toModelOutput: async ({ output }) => {
      let entry = findEntry(d.entries, (output as { name: string }).name)!;
      let image = await d.loadImage(entry.name);
      let reference = attachmentReferencePart({
        type: 'attachment',
        attachmentId: entry.id,
        name: entry.name,
        mediaType: entry.mediaType,
        kind: 'image',
        size: entry.size
      });

      return {
        type: 'content',
        value: [
          { type: 'text', text: reference.text, providerOptions: reference.providerOptions },
          {
            type: 'file',
            data: { type: 'data', data: image.data },
            mediaType: image.mediaType,
            filename: entry.name,
            providerOptions: { metorial: { attachmentContent: entry.id } }
          }
        ]
      };
    }
  });
