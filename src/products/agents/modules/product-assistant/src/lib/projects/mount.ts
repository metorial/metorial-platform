import { db } from '@metorial/db';
import type { FileContent, IFileSystem } from 'just-bash';
import { loadAttachmentContent } from '../attachments/content';
import { createReadOnlyFs } from '../attachments/mount';
import { InMemoryFs } from '../sandbox/bash';
import { storagePaths, type ProjectFileEntry, type ProjectFileRecord } from './types';

export let projectFilePath = (name: string) => `${storagePaths.projectFiles}/${name}`;

export let createProjectFilesMount = async (d: {
  files: Pick<ProjectFileRecord, 'id' | 'name' | 'kind' | 'mediaType' | 'byteSize' | 'file'>[];
}): Promise<{ fs: IFileSystem; entries: ProjectFileEntry[] }> => {
  let inner = new InMemoryFs();
  let entries: ProjectFileEntry[] = [];

  for (let file of d.files) {
    inner.writeFileLazy(`/${file.name}`, async (): Promise<FileContent> => {
      let content = await loadAttachmentContent(file);

      return content.kind == 'text' ? content.text : content.data;
    });

    entries.push({
      id: file.id,
      path: projectFilePath(file.name),
      name: file.name,
      kind: file.kind,
      mediaType: file.mediaType,
      size: file.byteSize
    });
  }

  return { fs: createReadOnlyFs(inner, 'the project files folder'), entries };
};

export let createProjectFileImageLoader =
  (d: { entries: ProjectFileEntry[]; assistantProject: { oid: bigint } }) =>
  async (path: string) => {
    let entry = d.entries.find(item => item.path == path || item.name == path);
    if (!entry || entry.kind != 'image') {
      throw new Error(`Project file "${path}" is not an image.`);
    }

    let file = await db.productAssistantProjectFile.findFirstOrThrow({
      where: { id: entry.id, assistantProjectOid: d.assistantProject.oid },
      include: { file: true }
    });
    let content = await loadAttachmentContent(file);
    if (content.kind != 'image') throw new Error(`Project file "${path}" is not an image.`);

    return { mediaType: content.mediaType, data: content.data };
  };
