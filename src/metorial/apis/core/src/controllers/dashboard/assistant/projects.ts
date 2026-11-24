import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import {
  productAssistantProjectFileService,
  productAssistantProjectService,
  productAssistantProjectSkillService,
  productAssistantScopedFileService
} from '@metorial/module-product-assistant';
import {
  assistantProjectFilePresenter,
  assistantProjectPresenter,
  assistantProjectSkillPresenter,
  assistantScopedFilePresenter
} from '@metorial/presenters';
import { requireParam } from '../../../lib/requireParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import {
  assistantConversationGroup,
  assistantInstanceGroup,
  assistantWritableConversationGroup,
  getAssistantAccess,
  getAssistantScope
} from './context';

let readProjects = checkAccess({
  possibleScopes: [
    'instance.assistant.project:read',
    'consumer#instance.assistant.project:read'
  ]
});

let writeProjects = checkAccess({
  possibleScopes: [
    'instance.assistant.project:write',
    'consumer#instance.assistant.project:write'
  ]
});

let readConversations = checkAccess({
  possibleScopes: [
    'instance.assistant.conversation:read',
    'consumer#instance.assistant.conversation:read'
  ]
});

let writeConversations = checkAccess({
  possibleScopes: [
    'instance.assistant.conversation:write',
    'consumer#instance.assistant.conversation:write'
  ]
});

let getProjectScope = (ctx: Parameters<typeof getAssistantScope>[0] & { params: any }) => ({
  ...getAssistantScope(ctx),
  assistantProjectId: requireParam(ctx.params, 'assistantProjectId')
});

export let assistantProjectHandlers = {
  listAssistantProjects: assistantInstanceGroup
    .get(instancePath('projects', 'projects.list'), {
      name: 'List assistant projects',
      description: 'List your assistant projects in an instance.',
      agentAccess: 'deny'
    })
    .use(readProjects)
    .use(requireConsumerTokenForPublishableKey())
    .query('default', Paginator.validate(v.object({})))
    .outputList(assistantProjectPresenter)
    .do(async ctx => {
      let paginator = await productAssistantProjectService.list(getAssistantScope(ctx));
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, assistantProject =>
        assistantProjectPresenter.present({ assistantProject })
      );
    }),

  createAssistantProject: assistantInstanceGroup
    .post(instancePath('projects', 'projects.create'), {
      name: 'Create assistant project',
      description:
        'Create a project that groups assistant conversations with shared instructions, files, skills, a workspace and memories.',
      agentAccess: 'deny'
    })
    .use(writeProjects)
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        name: v.string({ description: 'The name of the project, 1 to 100 characters' }),
        description: v.optional(
          v.nullable(
            v.string({ description: 'A description of the project, up to 500 characters' })
          )
        ),
        instructions: v.optional(
          v.nullable(
            v.string({
              description:
                'Instructions the assistant follows in every conversation of the project, up to 8192 characters'
            })
          )
        )
      })
    )
    .output(assistantProjectPresenter)
    .do(async ctx => {
      let assistantProject = await productAssistantProjectService.create({
        ...getAssistantScope(ctx),
        auditScope: ctx.auditScope,
        input: {
          name: ctx.body.name,
          description: ctx.body.description,
          instructions: ctx.body.instructions
        }
      });

      return assistantProjectPresenter.present({ assistantProject });
    }),

  getAssistantProject: assistantInstanceGroup
    .get(instancePath('projects/:assistantProjectId', 'projects.get'), {
      name: 'Get assistant project',
      description: 'Get one of your assistant projects.',
      agentAccess: 'deny'
    })
    .use(readProjects)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantProjectPresenter)
    .do(async ctx => {
      let assistantProject = await productAssistantProjectService.get(getProjectScope(ctx));

      return assistantProjectPresenter.present({ assistantProject });
    }),

  updateAssistantProject: assistantInstanceGroup
    .patch(instancePath('projects/:assistantProjectId', 'projects.update'), {
      name: 'Update assistant project',
      description:
        'Update the name, description or instructions of an assistant project. Send null to clear the description or instructions.',
      agentAccess: 'deny'
    })
    .use(writeProjects)
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        name: v.optional(
          v.string({ description: 'The name of the project, 1 to 100 characters' })
        ),
        description: v.optional(
          v.nullable(
            v.string({ description: 'A description of the project, up to 500 characters' })
          )
        ),
        instructions: v.optional(
          v.nullable(
            v.string({
              description:
                'Instructions the assistant follows in every conversation of the project, up to 8192 characters'
            })
          )
        )
      })
    )
    .output(assistantProjectPresenter)
    .do(async ctx => {
      let assistantProject = await productAssistantProjectService.update({
        ...getProjectScope(ctx),
        auditScope: ctx.auditScope,
        input: {
          name: ctx.body.name,
          description: ctx.body.description,
          instructions: ctx.body.instructions
        }
      });

      return assistantProjectPresenter.present({ assistantProject });
    }),

  deleteAssistantProject: assistantInstanceGroup
    .delete(instancePath('projects/:assistantProjectId', 'projects.delete'), {
      name: 'Delete assistant project',
      description:
        'Delete an assistant project together with its conversations, files, skills, workspace and memories. Deletion finishes in the background; the project is returned with the deleting status.',
      agentAccess: 'deny'
    })
    .use(writeProjects)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantProjectPresenter)
    .do(async ctx => {
      let assistantProject = await productAssistantProjectService.delete({
        ...getProjectScope(ctx),
        auditScope: ctx.auditScope
      });

      return assistantProjectPresenter.present({ assistantProject });
    }),

  listAssistantProjectFiles: assistantInstanceGroup
    .get(instancePath('projects/:assistantProjectId/files', 'projects.files.list'), {
      name: 'List assistant project files',
      description: 'List the files added to an assistant project.',
      agentAccess: 'deny'
    })
    .use(readProjects)
    .use(requireConsumerTokenForPublishableKey())
    .query('default', Paginator.validate(v.object({})))
    .outputList(assistantProjectFilePresenter)
    .do(async ctx => {
      let paginator = await productAssistantProjectFileService.list(getProjectScope(ctx));
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, projectFile =>
        assistantProjectFilePresenter.present({ projectFile })
      );
    }),

  createAssistantProjectFile: assistantInstanceGroup
    .post(instancePath('projects/:assistantProjectId/files', 'projects.files.create'), {
      name: 'Create assistant project file',
      description:
        'Add an uploaded file to an assistant project. Upload the file with the assistant_attachment purpose first. The assistant can read project files in every conversation of the project.',
      agentAccess: 'deny'
    })
    .use(writeProjects)
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        file_id: v.string({
          description: 'The id of a file you uploaded with the assistant_attachment purpose'
        })
      })
    )
    .output(assistantProjectFilePresenter)
    .do(async ctx => {
      let projectFile = await productAssistantProjectFileService.create({
        ...getProjectScope(ctx),
        access: await getAssistantAccess(ctx),
        auditScope: ctx.auditScope,
        fileId: ctx.body.file_id
      });

      return assistantProjectFilePresenter.present({ projectFile });
    }),

  getAssistantProjectFile: assistantInstanceGroup
    .get(
      instancePath(
        'projects/:assistantProjectId/files/:assistantProjectFileId',
        'projects.files.get'
      ),
      {
        name: 'Get assistant project file',
        description: 'Get a file of an assistant project, including its content.',
        agentAccess: 'deny'
      }
    )
    .use(readProjects)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantProjectFilePresenter)
    .do(async ctx => {
      let { projectFile, content } = await productAssistantProjectFileService.getWithContent({
        ...getProjectScope(ctx),
        projectFileId: requireParam(ctx.params, 'assistantProjectFileId')
      });

      return assistantProjectFilePresenter.present({ projectFile, content });
    }),

  deleteAssistantProjectFile: assistantInstanceGroup
    .delete(
      instancePath(
        'projects/:assistantProjectId/files/:assistantProjectFileId',
        'projects.files.delete'
      ),
      {
        name: 'Delete assistant project file',
        description: 'Remove a file from an assistant project.',
        agentAccess: 'deny'
      }
    )
    .use(writeProjects)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantProjectFilePresenter)
    .do(async ctx => {
      let projectFile = await productAssistantProjectFileService.delete({
        ...getProjectScope(ctx),
        auditScope: ctx.auditScope,
        projectFileId: requireParam(ctx.params, 'assistantProjectFileId')
      });

      return assistantProjectFilePresenter.present({ projectFile });
    }),

  listAssistantProjectSkills: assistantInstanceGroup
    .get(instancePath('projects/:assistantProjectId/skills', 'projects.skills.list'), {
      name: 'List assistant project skills',
      description: 'List the skills attached to an assistant project.',
      agentAccess: 'deny'
    })
    .use(readProjects)
    .use(requireConsumerTokenForPublishableKey())
    .query('default', Paginator.validate(v.object({})))
    .outputList(assistantProjectSkillPresenter)
    .do(async ctx => {
      let paginator = await productAssistantProjectSkillService.list({
        ...getProjectScope(ctx),
        access: await getAssistantAccess(ctx)
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, projectSkill =>
        assistantProjectSkillPresenter.present({ projectSkill })
      );
    }),

  attachAssistantProjectSkill: assistantInstanceGroup
    .post(instancePath('projects/:assistantProjectId/skills', 'projects.skills.attach'), {
      name: 'Attach skill to assistant project',
      description:
        'Attach a skill you can read to an assistant project. The assistant can use it in every conversation of the project.',
      agentAccess: 'deny'
    })
    .use(writeProjects)
    .use(requireConsumerTokenForPublishableKey())
    .body(
      'default',
      v.object({
        skill_id: v.string({ description: 'The id of the skill to attach' })
      })
    )
    .output(assistantProjectSkillPresenter)
    .do(async ctx => {
      let projectSkill = await productAssistantProjectSkillService.attach({
        ...getProjectScope(ctx),
        access: await getAssistantAccess(ctx),
        auditScope: ctx.auditScope,
        skillId: ctx.body.skill_id
      });

      return assistantProjectSkillPresenter.present({ projectSkill });
    }),

  detachAssistantProjectSkill: assistantInstanceGroup
    .delete(
      instancePath(
        'projects/:assistantProjectId/skills/:assistantProjectSkillId',
        'projects.skills.detach'
      ),
      {
        name: 'Detach skill from assistant project',
        description: 'Remove a skill from an assistant project.',
        agentAccess: 'deny'
      }
    )
    .use(writeProjects)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantProjectSkillPresenter)
    .do(async ctx => {
      let projectSkill = await productAssistantProjectSkillService.detach({
        ...getProjectScope(ctx),
        access: await getAssistantAccess(ctx),
        auditScope: ctx.auditScope,
        projectSkillId: requireParam(ctx.params, 'assistantProjectSkillId')
      });

      return assistantProjectSkillPresenter.present({ projectSkill });
    }),

  listAssistantProjectWorkspace: assistantInstanceGroup
    .get(instancePath('projects/:assistantProjectId/workspace', 'projects.workspace.list'), {
      name: 'List assistant project workspace files',
      description: 'List the files in the shared workspace of an assistant project.',
      agentAccess: 'deny'
    })
    .use(readProjects)
    .use(requireConsumerTokenForPublishableKey())
    .query('default', Paginator.validate(v.object({})))
    .outputList(assistantScopedFilePresenter)
    .do(async ctx => {
      let paginator = await productAssistantScopedFileService.list({
        ...getProjectScope(ctx),
        area: 'project_workspace'
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, scopedFile =>
        assistantScopedFilePresenter.present({ scopedFile })
      );
    }),

  listAssistantProjectMemories: assistantInstanceGroup
    .get(instancePath('projects/:assistantProjectId/memories', 'projects.memories.list'), {
      name: 'List assistant project memories',
      description: 'List the memory files of an assistant project.',
      agentAccess: 'deny'
    })
    .use(readProjects)
    .use(requireConsumerTokenForPublishableKey())
    .query('default', Paginator.validate(v.object({})))
    .outputList(assistantScopedFilePresenter)
    .do(async ctx => {
      let paginator = await productAssistantScopedFileService.list({
        ...getProjectScope(ctx),
        area: 'project_memories'
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, scopedFile =>
        assistantScopedFilePresenter.present({ scopedFile })
      );
    }),

  getAssistantProjectScopedFile: assistantInstanceGroup
    .get(
      instancePath(
        'projects/:assistantProjectId/scoped_files/:assistantScopedFileId',
        'projects.scoped_files.get'
      ),
      {
        name: 'Get assistant project workspace or memory file',
        description:
          'Get a workspace or memory file of an assistant project, including its content.',
        agentAccess: 'deny'
      }
    )
    .use(readProjects)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantScopedFilePresenter)
    .do(async ctx => {
      let { scopedFile, content } = await productAssistantScopedFileService.getContent({
        ...getProjectScope(ctx),
        scopedFileId: requireParam(ctx.params, 'assistantScopedFileId')
      });

      return assistantScopedFilePresenter.present({ scopedFile, content });
    }),

  deleteAssistantProjectScopedFile: assistantInstanceGroup
    .delete(
      instancePath(
        'projects/:assistantProjectId/scoped_files/:assistantScopedFileId',
        'projects.scoped_files.delete'
      ),
      {
        name: 'Delete assistant project workspace or memory file',
        description: 'Delete a workspace or memory file of an assistant project.',
        agentAccess: 'deny'
      }
    )
    .use(writeProjects)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantScopedFilePresenter)
    .do(async ctx => {
      let scopedFile = await productAssistantScopedFileService.delete({
        ...getProjectScope(ctx),
        auditScope: ctx.auditScope,
        scopedFileId: requireParam(ctx.params, 'assistantScopedFileId')
      });

      return assistantScopedFilePresenter.present({ scopedFile });
    }),

  listAssistantConversationWorkspace: assistantConversationGroup
    .get(
      instancePath(
        'conversations/:assistantConversationId/workspace',
        'conversations.workspace.list'
      ),
      {
        name: 'List assistant conversation workspace files',
        description: 'List the files in the scratch workspace of an assistant conversation.',
        agentAccess: 'deny'
      }
    )
    .use(readConversations)
    .use(requireConsumerTokenForPublishableKey())
    .query('default', Paginator.validate(v.object({})))
    .outputList(assistantScopedFilePresenter)
    .do(async ctx => {
      let paginator = await productAssistantScopedFileService.listForConversation({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation
      });
      let list = await paginator.run(ctx.query);

      return Paginator.present(list, scopedFile =>
        assistantScopedFilePresenter.present({ scopedFile })
      );
    }),

  getAssistantConversationScopedFile: assistantConversationGroup
    .get(
      instancePath(
        'conversations/:assistantConversationId/scoped_files/:assistantScopedFileId',
        'conversations.scoped_files.get'
      ),
      {
        name: 'Get assistant conversation workspace file',
        description:
          'Get a file of the scratch workspace of an assistant conversation, including its content.',
        agentAccess: 'deny'
      }
    )
    .use(readConversations)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantScopedFilePresenter)
    .do(async ctx => {
      let { scopedFile, content } =
        await productAssistantScopedFileService.getContentForConversation({
          ...getAssistantScope(ctx),
          conversation: ctx.assistantConversation,
          scopedFileId: requireParam(ctx.params, 'assistantScopedFileId')
        });

      return assistantScopedFilePresenter.present({ scopedFile, content });
    }),

  deleteAssistantConversationScopedFile: assistantWritableConversationGroup
    .delete(
      instancePath(
        'conversations/:assistantConversationId/scoped_files/:assistantScopedFileId',
        'conversations.scoped_files.delete'
      ),
      {
        name: 'Delete assistant conversation workspace file',
        description: 'Delete a file from the scratch workspace of an assistant conversation.',
        agentAccess: 'deny'
      }
    )
    .use(writeConversations)
    .use(requireConsumerTokenForPublishableKey())
    .output(assistantScopedFilePresenter)
    .do(async ctx => {
      let scopedFile = await productAssistantScopedFileService.deleteForConversation({
        ...getAssistantScope(ctx),
        conversation: ctx.assistantConversation,
        auditScope: ctx.auditScope,
        scopedFileId: requireParam(ctx.params, 'assistantScopedFileId')
      });

      return assistantScopedFilePresenter.present({ scopedFile });
    })
};
