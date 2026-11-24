import { anthropic } from '@ai-sdk/anthropic';
import type { ToolSet } from 'ai';
import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { getConfig } from '@metorial/config';
import type { Instance, Project } from '@metorial/db';
import { flagService, getFlagDisabledReason, isFlagEnabled } from '@metorial/module-flags';
import { internalOAuthService } from '@metorial/module-machine-access';
import {
  createAgentApiClient,
  createAgentApiTools,
  getAgentApiCatalog
} from '@metorial/metorial-api-tools';
import { db } from '@metorial/db';
import { agentTools } from '../../../lib/agentTools';
import {
  implementation,
  restoreAssistantAccess,
  serializeAssistantAccess,
  type AgentCapabilities
} from '../../../lib/definitions';
import { createActorWorkspace } from '../../../lib/actorWorkspace';
import { Agent } from '../../../lib/open-harness';
import { assertAiChatAllowed } from '../../../lib/reducedSubprocessors';
import { attachAgentRunExtension } from '../../../lib/run/extension';
import { productAssistantActorPreferenceService } from '../../../services/actorPreference';
import { productAssistantConversationSkillService } from '../../../services/conversationSkill';
import {
  createAttachmentImageLoader,
  createAttachmentsMount,
  createViewAttachmentTool,
  viewAttachmentToolName
} from '../../../lib/attachments';
import {
  createProjectFileImageLoader,
  createProjectFilesMount,
  loadProjectContext,
  renderProjectSection,
  resolveProjectSkills
} from '../../../lib/projects';
import {
  createUserSkillsMount,
  mergeUserSkills,
  renderUserSkillsSection,
  userSkillsMountPath
} from '../../../lib/userSkills';
import { claudeHaiku55, claudeSonnet55 } from '../../models/anthropic';
import { createApprovalPolicy, resolveWriteApproval } from './approval';
import {
  dashboardConversationInput,
  dashboardRequestInput,
  type DashboardConversationInput,
  type DashboardRequest,
  type DashboardSurface
} from './context';
import { renderAgentsMd, renderAttachmentsSection, renderSystemPrompt } from './prompts';
import {
  assertAgentSpendAvailable,
  checkAgentSpend,
  recordAgentSpend,
  spendLimitReachedMessage
} from './spend';
import { createDashboardSandbox, WORKSPACE_PATHS } from './workspace';

let MAX_STEPS = 60;
let WRAP_UP_STEPS = 4;
let SPILL_THRESHOLD_BYTES = 8_192;
let TOKEN_REFRESH_MARGIN_MS = 60_000;

let CLEAR_TOOL_USES_TRIGGER_TOKENS = 100_000;
let CLEAR_TOOL_USES_KEEP = 8;
let CLEAR_TOOL_USES_AT_LEAST_TOKENS = 20_000;
let COMPACT_TRIGGER_TOKENS = 160_000;

let COMPACT_INSTRUCTIONS =
  'Summarize the conversation for yourself so you can continue seamlessly. Keep: what the user asked for, what has been done and what is still open, exact identifiers of the resources involved (ids, names, slugs), decisions and preferences the user stated, and any pending approvals or errors. Drop raw API payloads and verbose tool output.';

let assertDashboardAgentAllowed = async (d: { project: Project; instance: Instance }) => {
  assertAiChatAllowed(d.project);

  let scope = await db.instance.findUniqueOrThrow({
    where: { oid: d.instance.oid },
    include: { organization: true, project: true }
  });
  let flags = await flagService.getFlags({
    organization: scope.organization,
    project: scope.project
  });

  let flag = flags['dashboard-agent'];
  if (isFlagEnabled(flag)) return;

  throw new ServiceError(
    forbiddenError({
      message:
        getFlagDisabledReason(flag) ?? 'The Metorial Agent is not enabled for this account.'
    })
  );
};

let createTokenProvider = (d: {
  surface: DashboardSurface;
  resourceActor: Parameters<
    typeof internalOAuthService.ensureAgentTokenForMember
  >[0]['resourceActor'];
  instance: Instance;
}) => {
  let cached: { token: string; expiresAt: Date } | undefined;

  return async () => {
    if (!cached || cached.expiresAt.getTime() - Date.now() < TOKEN_REFRESH_MARGIN_MS) {
      cached =
        d.surface == 'consumer'
          ? await internalOAuthService.ensureAgentTokenForConsumer({
              resourceActor: d.resourceActor,
              instance: d.instance
            })
          : await internalOAuthService.ensureAgentTokenForMember({
              resourceActor: d.resourceActor,
              instance: d.instance
            });
    }

    return cached.token;
  };
};

let capabilities: AgentCapabilities = {
  todos: true,
  questions: true,
  handoffTargets: [],
  subagents: false
};

export let dashboardAssistantImplementation = implementation({
  defaultModel: claudeSonnet55,
  availableModels: [claudeSonnet55, claudeHaiku55],
  slug: 'dashboard',
  name: 'Metorial Agent',
  capabilities,

  input: dashboardConversationInput,

  async handleInput(d): Promise<DashboardConversationInput> {
    await assertDashboardAgentAllowed(d);

    return { surface: d.actor.consumerOid != null ? 'consumer' : 'member' };
  },

  requestInput: dashboardRequestInput,

  async handleRequestInput(d): Promise<DashboardRequest> {
    if (!d.access) {
      throw new ServiceError(
        forbiddenError({ message: 'The Metorial Agent requires an authenticated user.' })
      );
    }

    await assertDashboardAgentAllowed(d);
    await assertAgentSpendAvailable({ instance: d.instance });

    return {
      surface: d.conversationInput.surface,
      page: d.requestInput.page,
      slack: d.requestInput.slack,
      access: serializeAssistantAccess({ actor: d.actor, access: d.access })
    };
  },

  async getAgent(d) {
    let request = d.requestInput;
    if (!request) throw new Error('The Metorial Agent requires a request context');

    await assertDashboardAgentAllowed(d);
    await assertAgentSpendAvailable({ instance: d.instance });

    let access = await restoreAssistantAccess({
      project: d.project,
      instance: d.instance,
      claims: request.access
    });

    let projectContext = await loadProjectContext({ conversation: d.conversation });

    let [catalog, preference, workspace] = await Promise.all([
      getAgentApiCatalog(request.surface),
      productAssistantActorPreferenceService.get({
        assistant: d.assistant,
        actor: access.actor
      }),
      createActorWorkspace({
        actor: access.actor,
        conversation: d.conversation,
        assistantProject: projectContext?.project
      })
    ]);

    let writeApproval = resolveWriteApproval({
      preference: preference.writeApproval,
      conversationGrant: d.conversation.writeApprovalGrant
    });

    let client = createAgentApiClient({
      baseUrl: getConfig().urls.apiUrl,
      apiVersion: catalog.apiVersion,
      instanceId: d.instance.id,
      getToken: createTokenProvider({
        surface: request.surface,
        resourceActor: access.actor,
        instance: d.instance
      })
    });

    let [conversationSkills, projectSkills] = await Promise.all([
      productAssistantConversationSkillService.resolveForRequest({
        project: d.project,
        instance: d.instance,
        conversation: d.conversation,
        access
      }),
      projectContext
        ? resolveProjectSkills({
            project: d.project,
            instance: d.instance,
            access,
            context: projectContext
          })
        : undefined
    ]);
    let userSkills = mergeUserSkills({
      project: projectSkills,
      conversation: conversationSkills
    });
    let userSkillsMount = await createUserSkillsMount({
      project: d.project,
      instance: d.instance,
      access,
      resolved: userSkills.available
    });

    let attachmentsMount = await createAttachmentsMount({
      conversation: d.conversation,
      actor: access.actor,
      messageChainIds: d.messageChainIds
    });
    let projectFilesMount = projectContext
      ? await createProjectFilesMount({ files: projectContext.files })
      : undefined;

    let loadAttachmentImage = createAttachmentImageLoader({
      entries: attachmentsMount.entries,
      conversation: d.conversation
    });
    let loadProjectImage =
      projectContext && projectFilesMount
        ? createProjectFileImageLoader({
            entries: projectFilesMount.entries,
            assistantProject: projectContext.project
          })
        : undefined;
    let viewAttachment = createViewAttachmentTool({
      entries: [...attachmentsMount.entries, ...(projectFilesMount?.entries ?? [])],
      loadImage: async path =>
        loadProjectImage && path.startsWith(`${WORKSPACE_PATHS.projectFiles}/`)
          ? await loadProjectImage(path)
          : await loadAttachmentImage(path)
    });

    let dashboardSandbox = await createDashboardSandbox({
      surface: request.surface,
      agentsMd: renderAgentsMd({
        surface: request.surface,
        catalog,
        inProject: !!projectContext,
        projectSection:
          projectContext && projectFilesMount
            ? renderProjectSection({
                project: projectContext.project,
                files: projectFilesMount.entries,
                skillCount: userSkillsMount.entries.filter(entry => entry.source == 'project')
                  .length
              })
            : undefined,
        extraSections: [
          renderAttachmentsSection(attachmentsMount.entries),
          renderUserSkillsSection({
            entries: userSkillsMount.entries,
            unavailable: userSkills.unavailable
          })
        ]
      }),
      workspaceFs: workspace.workspaceFs,
      memoriesFs: workspace.memoriesFs,
      projectWorkspaceFs: workspace.projectWorkspaceFs,
      projectMemoriesFs: workspace.projectMemoriesFs,
      projectFilesFs: projectFilesMount?.fs,
      extraMounts: [
        { mountPoint: userSkillsMountPath, filesystem: userSkillsMount.fs },
        { mountPoint: WORKSPACE_PATHS.attachments, filesystem: attachmentsMount.fs }
      ],
      catalog,
      client
    });

    let apiTools = createAgentApiTools({
      catalog,
      client,
      needsApproval: createApprovalPolicy({ getWriteApproval: () => writeApproval }),
      spill: {
        writeFile: dashboardSandbox.writeSpill,
        mkdir: dashboardSandbox.mkdirSpill,
        dir: WORKSPACE_PATHS.results,
        thresholdBytes: SPILL_THRESHOLD_BYTES
      },
      coreToolKeys: []
    });

    let extras = agentTools({ capabilities, context: d });

    let agent = new Agent({
      name: 'Metorial Agent',
      model: d.model.model,
      systemPrompt: [
        renderSystemPrompt({
          surface: request.surface,
          page: request.page,
          slack: request.slack,
          memoryIndex: await workspace.readMemoryIndex(),
          project: projectContext
            ? {
                name: projectContext.project.name,
                instructions: projectContext.project.instructions,
                memoryIndex: await workspace.readProjectMemoryIndex()
              }
            : null,
          writeApproval
        }),
        extras.systemPrompt
      ]
        .filter(Boolean)
        .join('\n\n'),
      filesystem: dashboardSandbox.sandbox.fs,
      instructions: false,
      tools: {
        tool_search: anthropic.tools.toolSearchBm25_20251119() as unknown as ToolSet[string],
        ...dashboardSandbox.sandbox.tools,
        [viewAttachmentToolName]: viewAttachment as unknown as ToolSet[string],
        ...apiTools,
        ...extras.tools
      },
      maxSteps: MAX_STEPS,
      wrapUpSteps: WRAP_UP_STEPS,
      compaction: undefined,
      providerOptions: {
        anthropic: {
          thinking: { type: 'adaptive' },
          effort: 'medium',
          contextManagement: {
            edits: [
              {
                type: 'clear_tool_uses_20250919',
                trigger: { type: 'input_tokens', value: CLEAR_TOOL_USES_TRIGGER_TOKENS },
                keep: { type: 'tool_uses', value: CLEAR_TOOL_USES_KEEP },
                clearAtLeast: { type: 'input_tokens', value: CLEAR_TOOL_USES_AT_LEAST_TOKENS }
              },
              {
                type: 'compact_20260112',
                trigger: { type: 'input_tokens', value: COMPACT_TRIGGER_TOKENS },
                instructions: COMPACT_INSTRUCTIONS
              }
            ]
          }
        },
        gateway: {
          only: ['anthropic'],
          caching: 'auto',
          sessionId: d.conversation.id
        }
      },
      async beforeStep() {
        let result = await checkAgentSpend({ instance: d.instance });
        if (!result.allowed) return { stop: { message: spendLimitReachedMessage } };
      },
      async afterStep(step) {
        await recordAgentSpend({ instance: d.instance, costUsd: step.costUsd });
      }
    });

    return attachAgentRunExtension(agent, {
      close: async () => {
        await workspace.commit();
      }
    });
  }
});
