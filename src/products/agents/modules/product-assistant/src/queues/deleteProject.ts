import { db, withTransaction } from '@metorial/db';
import { createQueue, pacedDelay } from '@metorial/queue';
import {
  createProjectDeletionAuditScope,
  projectDeleteJobName
} from '../lib/projectDeletionAuditScope';
import { projectDeleteChunkSize } from '../lib/projectLimits';
import {
  deleteRegisteredFileQuietly,
  releaseFileReference
} from '../lib/attachments/register';
import { productAssistantConversationService } from '../services/conversation';
import { projectFileReferenceEntityType } from '../services/assistantProjectFile';

export let deleteProjectQueue = createQueue<{ assistantProjectId: string }>({
  name: projectDeleteJobName,
  workerOpts: { concurrency: 5 }
});

export let deleteProjectQueueProcessor = deleteProjectQueue.process(async data => {
  let assistantProject = await db.productAssistantProject.findFirst({
    where: { id: data.assistantProjectId, status: 'deleting' }
  });
  if (!assistantProject) return;

  let deleted = await productAssistantConversationService.deleteConversationsForProject({
    assistantProject,
    limit: projectDeleteChunkSize
  });

  if (deleted >= projectDeleteChunkSize) {
    await deleteProjectQueue.add(data, pacedDelay({ baseMs: 1_000, jitterMs: 1_000 }));
    return;
  }

  let auditScope = await createProjectDeletionAuditScope({ assistantProject });
  let files = await db.productAssistantProjectFile.findMany({
    where: { assistantProjectOid: assistantProject.oid },
    include: { file: true }
  });

  await withTransaction(async tx => {
    for (let file of files) {
      await releaseFileReference({
        entityType: projectFileReferenceEntityType,
        entityId: file.id
      });
    }

    await tx.productAssistantProject.deleteMany({ where: { oid: assistantProject.oid } });
  });

  for (let file of files) {
    await deleteRegisteredFileQuietly({ file: file.file, auditScope });
  }
});
