import { jsonSchema, tool } from 'ai';
import { attachmentReferencePart } from './model';
import type { AttachmentMountEntry } from './mount';

type ViewAttachmentInput = { name: string };

let findEntry = (entries: AttachmentMountEntry[], nameOrPath: string) =>
  entries.find(entry => entry.path == nameOrPath) ??
  entries.find(entry => entry.name == nameOrPath);

export let viewAttachmentToolName = 'view_attachment';

export let createViewAttachmentTool = (d: {
  entries: AttachmentMountEntry[];
  loadImage: (path: string) => Promise<{ mediaType: string; data: Uint8Array }>;
}) =>
  tool({
    description:
      'Look at an image the user attached to this conversation or that belongs to its project. Use it to see an image again, for example after earlier turns were summarized. Text files are read from their folder with the shell tools.',
    inputSchema: jsonSchema<ViewAttachmentInput>({
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description:
            'The file path as listed in agents.md, like /attachments/shot.png or /project/files/diagram.png. A bare file name also works and resolves to the conversation attachments first.'
        }
      },
      required: ['name'],
      additionalProperties: false
    }),
    execute: async ({ name }) => {
      let entry = findEntry(d.entries, name);
      if (!entry) {
        throw new Error(
          `File "${name}" not found. Available images: ${
            d.entries
              .filter(item => item.kind == 'image')
              .map(item => item.path)
              .join(', ') || 'none'
          }`
        );
      }
      if (entry.kind != 'image') {
        throw new Error(
          `"${entry.name}" is a text file. Read ${entry.path} with the shell tools.`
        );
      }

      return {
        name: entry.name,
        path: entry.path,
        mediaType: entry.mediaType,
        size: entry.size
      };
    },
    toModelOutput: async ({ output }) => {
      let entry = findEntry(d.entries, (output as { path: string }).path)!;
      let image = await d.loadImage(entry.path);
      let reference = attachmentReferencePart({
        type: 'attachment',
        attachmentId: entry.id,
        name: entry.name,
        mediaType: entry.mediaType,
        kind: 'image',
        size: entry.size,
        path: entry.path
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
