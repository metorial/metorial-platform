import { hydrateResourceOwners } from '@metorial/module-resource-actor';
import { badRequestError, notFoundError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { MagicMcpEndpointStatus } from '@metorial/db';
import { grantConsumerOwnedMagicMcpEndpointAccess } from '@metorial/consumer-magic-access';
import { consumerProfileService } from '@metorial/module-consumer-core';
import { skillPluginService } from '@metorial/module-skill-marketplace';
import { skillService } from '@metorial/module-skill';
import { skillGroupService } from '@metorial/module-skill-groups';
import {
  magicMcpEndpointService,
  magicMcpServerService,
  type MagicMcpEndpointMemberInput,
  type MagicMcpEndpointToolFilters
} from '@metorial/module-magic';
import { Controller } from '@metorial/rest';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { hasFlags } from '../../../middleware/hasFlags';
import { integrationsGroup, instancePath } from '../../../middleware/instanceGroup';
import { requireConsumerTokenForPublishableKey } from '../../../middleware/requireConsumerTokenForPublishableKey';
import { magicMcpEndpointPresenter } from '@metorial/presenters';
import { toolFiltersValidator } from '../sessions/_shared';
import { getSkillPluginAccess } from '../skills';
import { getOwnershipActor } from '../../../lib/ownershipActor';
import { getInstanceCargoAccess } from '../../../lib/cargoAccess';

export let magicMcpEndpointGroup = integrationsGroup.use(async ctx => {
  if (!ctx.params.magicMcpEndpointId) {
    throw new ServiceError(
      badRequestError({
        message: 'magicMcpEndpointId is required',
        description: 'The magicMcpEndpointId path parameter is required.'
      })
    );
  }

  let magicMcpEndpoint = await magicMcpEndpointService.getMagicMcpEndpointById({
    magicMcpEndpointId: ctx.params.magicMcpEndpointId,
    instance: ctx.instance,
    organizationActor: getOwnershipActor(ctx),
    accessTags: ctx.accessTags
  });

  return { magicMcpEndpoint };
});

let magicMcpEndpointStatusValues = ['active', 'archived', 'deleted'] as const;

let enableSkillEditingValidator = v.optional(
  v.boolean({
    description:
      'Expose skill editing tools on this endpoint so the connecting consumer can read and edit the skills they have access to. Only connections authenticated with a magic MCP token bound to a single consumer get the tools; connections using a publishable key do not. Requires skills to be enabled for the instance and consumer skill editing to be allowed for the project. The tools disappear if either is turned off later.'
  })
);

let maxSelectedSkillTargets = 100;

let enableSkillResourcesValidator = v.optional(
  v.boolean({
    description:
      'Serve skills on this endpoint over MCP (the skills extension: skill:// resources, skills/list and skills/get) so the connecting consumer can read the skills they have access to. Only connections authenticated with a magic MCP token bound to a single consumer get the skills. Requires skills to be enabled for the instance.'
  })
);

let skillSelectionValidator = v.optional(
  v.union(
    [
      v.object({
        type: v.literal('all', {
          description: 'Expose every skill the consumer has access to.'
        })
      }),
      v.object({
        type: v.literal('selected', {
          description: 'Expose only the listed skills and the skills in the listed groups.'
        }),
        skill_ids: v.optional(
          v.array(v.string(), {
            description: 'IDs of the skills to expose.',
            modifiers: [v.maxLength(maxSelectedSkillTargets)]
          })
        ),
        skill_group_ids: v.optional(
          v.array(v.string(), {
            description:
              'IDs of the skill groups to expose. Membership is resolved on every request.',
            modifiers: [v.maxLength(maxSelectedSkillTargets)]
          })
        )
      })
    ],
    {
      description:
        'Which skills the endpoint exposes, both as skill resources and through the skill editing tools. Defaults to all skills the consumer has access to. A `selected` selection on a consumer-owned endpoint requires the project to allow skill selection.'
    }
  )
);

let resolveSkillSelection = async (
  ctx: Parameters<typeof getInstanceCargoAccess>[0],
  selection:
    | { type: 'all' }
    | { type: 'selected'; skill_ids?: string[]; skill_group_ids?: string[] }
    | undefined
) => {
  if (!selection) return undefined;
  if (selection.type === 'all') return null;

  let { project, instance, accessTags } = await getInstanceCargoAccess(ctx);

  let [skills, skillGroups] = await Promise.all([
    Promise.all(
      (selection.skill_ids ?? []).map(skillId =>
        skillService.getSkillById({ project, instance, skillId, accessTags })
      )
    ),
    Promise.all(
      (selection.skill_group_ids ?? []).map(skillGroupId =>
        skillGroupService.getSkillGroupById({ project, instance, skillGroupId, accessTags })
      )
    )
  ]);

  return { skills, skillGroups };
};

let magicMcpEndpointServerValidator = v.object({
  magic_mcp_server_id: v.string({ description: 'Server to route to.' }),
  tool_filters: toolFiltersValidator
});

let magicMcpEndpointMemberValidator = v.object({
  type: v.literal('magic_mcp_server', {
    description: 'Routes to a magic MCP server.'
  }),
  magic_mcp_server_id: v.string({ description: 'Server to route to.' }),
  tool_filters: toolFiltersValidator
});

type MagicMcpEndpointMemberBody = {
  type: 'magic_mcp_server';
  magic_mcp_server_id: string;
  tool_filters?: MagicMcpEndpointToolFilters;
};

let resolveMagicMcpEndpointMembers = (d: {
  members?: MagicMcpEndpointMemberBody[];
  servers?: { magicMcpServerId: string; toolFilters?: MagicMcpEndpointToolFilters }[];
}): MagicMcpEndpointMemberInput[] | undefined => {
  if (!d.members && !d.servers) return undefined;

  return [
    ...(d.members ?? []).map(
      (member): MagicMcpEndpointMemberInput => ({
        type: 'magic_mcp_server',
        magicMcpServerId: member.magic_mcp_server_id,
        toolFilters: member.tool_filters
      })
    ),
    ...(d.servers ?? []).map(server => ({ type: 'magic_mcp_server' as const, ...server }))
  ];
};

let assertCanUseMemberServers = async (
  d: Omit<
    Parameters<typeof magicMcpServerService.getMagicMcpServerById>[0],
    'magicMcpServerId'
  > & {
    members: MagicMcpEndpointMemberInput[] | undefined;
  }
) => {
  await Promise.all(
    (d.members ?? []).flatMap(member =>
      member.type !== 'magic_mcp_server'
        ? []
        : magicMcpServerService.getMagicMcpServerById({
            instance: d.instance,
            organizationActor: d.organizationActor,
            magicMcpServerId: member.magicMcpServerId,
            accessTags: d.accessTags
          })
    )
  );
};

let resolveMagicMcpEndpointServers = (d: {
  magicMcpServer?: {
    magic_mcp_server_id: string;
    tool_filters?: MagicMcpEndpointToolFilters;
  }[];
  required?: boolean;
}) => {
  if (d.magicMcpServer?.length) {
    return d.magicMcpServer.map(server => ({
      magicMcpServerId: server.magic_mcp_server_id,
      toolFilters: server.tool_filters
    }));
  }

  if (d.required) {
    throw new ServiceError(
      badRequestError({
        message: 'At least one server is required.',
        description:
          'Provide either `magic_mcp_server_ids` or `servers` with at least one entry.'
      })
    );
  }

  return undefined;
};

let membersUpdateValidator = v.optional(
  v.array(magicMcpEndpointMemberValidator, {
    description:
      'What the endpoint routes to. Replaces all current members. Omit to keep the current members.'
  })
);

let requireConsumerOwnedEndpoint = (d: {
  consumerProfile?: { oid: bigint };
  magicMcpEndpoint: { consumerProfileOid: bigint | null };
}) => {
  if (d.consumerProfile && d.magicMcpEndpoint.consumerProfileOid !== d.consumerProfile.oid) {
    throw new ServiceError(notFoundError('magic_mcp.endpoint'));
  }
};

export let magicMcpEndpointController = Controller.create(
  {
    name: 'Magic MCP Endpoints',
    description:
      'A magic MCP endpoint is one connection URL that routes to several members, each a magic MCP server the endpoint exposes tools from.',
    hideInDocs: true
  },
  {
    list: integrationsGroup
      .get(instancePath('magic-mcp-endpoints', 'magicMcpEndpoints.list'), {
        name: 'List magic MCP endpoints',
        description: 'Returns a paginated list of magic MCP endpoints.'
      })
      .use(
        checkAccess({
          possibleScopes: [
            'instance.provider.session:read',
            'consumer#instance.magic_mcp:read'
          ]
        })
      )
      .use(requireConsumerTokenForPublishableKey())
      .outputList(magicMcpEndpointPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            ownership: v.optional(v.enumOf(['shared', 'usable', 'all']), {
              description:
                "Which resources to return under the resource ownership rules. 'shared' returns only resources that aren't owned, 'usable' returns shared resources plus owned resources the caller can use, 'all' returns every resource the caller can see. Defaults to 'usable' for consumers, and otherwise to 'shared' when ownership is enforced for the project and 'all' when it isn't."
            }),
            status: v.optional(
              v.union([
                v.enumOf([...magicMcpEndpointStatusValues]),
                v.array(v.enumOf([...magicMcpEndpointStatusValues]))
              ]),
              { description: 'Only return endpoints with one of these statuses.' }
            ),
            magic_mcp_server_id: v.optional(v.union([v.string(), v.array(v.string())]), {
              description: 'Only return endpoints routing to one of these servers.'
            }),
            search: v.optional(v.string({ description: 'Search by name or description.' }))
          })
        )
      )
      .use(hasFlags(['magic-mcp-enabled']))
      .do(async ctx => {
        let paginator = await magicMcpEndpointService.listMagicMcpEndpoints({
          instance: ctx.instance,
          organizationActor: getOwnershipActor(ctx),
          ownership: ctx.query.ownership,
          status: normalizeArrayParam<MagicMcpEndpointStatus>(ctx.query.status),
          magicMcpServerIds: normalizeArrayParam(ctx.query.magic_mcp_server_id),
          search: ctx.query.search,
          accessTags: ctx.accessTags
        });

        let list = await paginator.run(ctx.query);

        return Paginator.present(await hydrateResourceOwners(list), magicMcpEndpoint =>
          magicMcpEndpointPresenter.present({ magicMcpEndpoint, portal: ctx.portal })
        );
      }),

    get: magicMcpEndpointGroup
      .get(instancePath('magic-mcp-endpoints/:magicMcpEndpointId', 'magicMcpEndpoints.get'), {
        name: 'Get magic MCP endpoint',
        description: 'Retrieves a specific magic MCP endpoint.'
      })
      .use(
        checkAccess({
          possibleScopes: [
            'instance.provider.session:read',
            'consumer#instance.magic_mcp:read'
          ]
        })
      )
      .use(requireConsumerTokenForPublishableKey())
      .output(magicMcpEndpointPresenter)
      .use(hasFlags(['magic-mcp-enabled']))
      .do(async ctx => {
        return magicMcpEndpointPresenter.present(
          await hydrateResourceOwners({
            magicMcpEndpoint: ctx.magicMcpEndpoint,
            portal: ctx.portal
          })
        );
      }),

    create: integrationsGroup
      .post(instancePath('magic-mcp-endpoints', 'magicMcpEndpoints.create'), {
        name: 'Create magic MCP endpoint',
        description: 'Creates a magic MCP endpoint.'
      })
      .use(
        checkAccess({
          possibleScopes: [
            'instance.provider.session:write',
            'consumer#instance.magic_mcp:write'
          ],
          fineGrainedPolicy: 'deny'
        })
      )
      .body(
        'default',
        v.object({
          name: v.optional(v.string({ description: 'Display name.' })),
          description: v.optional(v.string({ description: 'Free-text description.' })),
          metadata: v.optional(
            v.record(v.any(), {
              description:
                'Custom data to identify or organize the endpoint. Replaces existing metadata.'
            })
          ),
          consumer_profile_id: v.optional(
            v.string({ description: 'Consumer profile that will own the endpoint.' })
          ),
          skill_plugin_id: v.optional(
            v.string({ description: 'Skill plugin the endpoint is created for.' })
          ),
          enable_skill_editing: enableSkillEditingValidator,
          enable_skill_resources: enableSkillResourcesValidator,
          skill_selection: skillSelectionValidator,
          members: v.optional(
            v.array(magicMcpEndpointMemberValidator, {
              description: 'What the endpoint routes to.'
            })
          ),
          magic_mcp_servers: v.optional(
            v.array(magicMcpEndpointServerValidator, {
              description:
                'Servers the endpoint routes to, added as `magic_mcp_server` members.'
            })
          )
        })
      )
      .output(magicMcpEndpointPresenter)
      .use(hasFlags(['magic-mcp-enabled']))
      .use(requireConsumerTokenForPublishableKey())
      .do(async ctx => {
        if (
          ctx.consumerProfile &&
          ctx.body.consumer_profile_id &&
          ctx.consumerProfile.id !== ctx.body.consumer_profile_id
        ) {
          throw new ServiceError(
            badRequestError({
              message: 'consumer_profile_id does not match authenticated consumer profile',
              description:
                'The consumer_profile_id in the request body does not match the authenticated consumer profile.'
            })
          );
        }

        let consumerProfile =
          ctx.consumerProfile ??
          (ctx.body.consumer_profile_id
            ? await consumerProfileService.getConsumerProfileByIdForInstance({
                instance: ctx.instance,
                consumerProfileId: ctx.body.consumer_profile_id
              })
            : undefined);
        let skillPlugin = ctx.body.skill_plugin_id
          ? await skillPluginService.getSkillPluginById({
              ...(await getSkillPluginAccess(ctx)),
              skillPluginId: ctx.body.skill_plugin_id
            })
          : undefined;
        let skillSelection = await resolveSkillSelection(ctx, ctx.body.skill_selection);
        let members = resolveMagicMcpEndpointMembers({
          members: ctx.body.members,
          servers: resolveMagicMcpEndpointServers({
            magicMcpServer: ctx.body.magic_mcp_servers
          })
        });

        if (skillPlugin || ctx.consumerProfile) {
          await assertCanUseMemberServers({
            instance: ctx.instance,
            organizationActor: getOwnershipActor(ctx),
            accessTags: ctx.accessTags,
            members
          });
        }

        let magicMcpEndpoint = await magicMcpEndpointService.createMagicMcpEndpoint({
          organizationActor: getOwnershipActor(ctx),
          auditScope: ctx.auditScope,
          instance: ctx.instance,
          input: {
            name: ctx.body.name,
            description: ctx.body.description,
            metadata: ctx.body.metadata,
            consumerProfile,
            skillPlugin,
            enableSkillEditing: ctx.body.enable_skill_editing,
            enableSkillResources: ctx.body.enable_skill_resources,
            skillSelection,
            members
          }
        });

        if (consumerProfile) {
          await grantConsumerOwnedMagicMcpEndpointAccess({
            organization: ctx.organization,
            consumerProfile,
            consumerGroups: ctx.consumerGroups,
            magicMcpEndpoint
          });
        }

        return magicMcpEndpointPresenter.present(
          await hydrateResourceOwners({
            magicMcpEndpoint,
            portal: ctx.portal
          })
        );
      }),

    delete: magicMcpEndpointGroup
      .delete(
        instancePath('magic-mcp-endpoints/:magicMcpEndpointId', 'magicMcpEndpoints.delete'),
        {
          name: 'Archive magic MCP endpoint',
          description: 'Archives a magic MCP endpoint.'
        }
      )
      .use(
        checkAccess({
          possibleScopes: [
            'instance.provider.session:write',
            'consumer#instance.magic_mcp:write'
          ],
          fineGrainedPolicy: 'deny'
        })
      )
      .output(magicMcpEndpointPresenter)
      .use(hasFlags(['magic-mcp-enabled']))
      .use(requireConsumerTokenForPublishableKey())
      .do(async ctx => {
        await magicMcpEndpointService.checkWriteAccess({
          endpoint: ctx.magicMcpEndpoint,
          instance: ctx.instance,
          accessTags: ctx.accessTags
        });

        let magicMcpEndpoint = await magicMcpEndpointService.archiveMagicMcpEndpoint({
          auditScope: ctx.auditScope,
          endpoint: ctx.magicMcpEndpoint
        });

        return magicMcpEndpointPresenter.present(
          await hydrateResourceOwners({
            magicMcpEndpoint,
            portal: ctx.portal
          })
        );
      }),

    update: magicMcpEndpointGroup
      .patch(
        instancePath('magic-mcp-endpoints/:magicMcpEndpointId', 'magicMcpEndpoints.update'),
        {
          name: 'Update magic MCP endpoint',
          description: 'Updates a magic MCP endpoint. Omitted fields keep their current value.'
        }
      )
      .use(
        checkAccess({
          possibleScopes: [
            'instance.provider.session:write',
            'consumer#instance.magic_mcp:write'
          ],
          fineGrainedPolicy: 'deny'
        })
      )
      .body(
        'mt_2026_01_01_magnetar',
        v.object({
          name: v.optional(v.string({ description: 'Display name.' })),
          description: v.optional(v.string({ description: 'Free-text description.' })),
          metadata: v.optional(
            v.record(v.any(), {
              description:
                'Custom data to identify or organize the endpoint. Replaces existing metadata.'
            })
          ),
          enable_skill_editing: enableSkillEditingValidator,
          enable_skill_resources: enableSkillResourcesValidator,
          skill_selection: skillSelectionValidator,
          members: membersUpdateValidator
        }),
        v => v
      )
      .body(
        'default',
        v.object({
          name: v.optional(v.string({ description: 'Display name.' })),
          description: v.optional(v.string({ description: 'Free-text description.' })),
          metadata: v.optional(
            v.record(v.any(), {
              description:
                'Custom data to identify or organize the endpoint. Replaces existing metadata.'
            })
          ),
          enable_skill_editing: enableSkillEditingValidator,
          enable_skill_resources: enableSkillResourcesValidator,
          skill_selection: skillSelectionValidator,
          members: membersUpdateValidator,
          source: v.optional(v.enumOf(['explorer']), {
            description:
              'Mark this resource as originating from the dashboard explorer and enable its owner lock and owner-only visibility.'
          })
        })
      )
      .output(magicMcpEndpointPresenter)
      .use(hasFlags(['magic-mcp-enabled']))
      .use(requireConsumerTokenForPublishableKey())
      .do(async ctx => {
        await magicMcpEndpointService.checkWriteAccess({
          endpoint: ctx.magicMcpEndpoint,
          instance: ctx.instance,
          accessTags: ctx.accessTags
        });

        let members = resolveMagicMcpEndpointMembers({ members: ctx.body.members });
        if (members) {
          requireConsumerOwnedEndpoint({
            consumerProfile: ctx.consumerProfile,
            magicMcpEndpoint: ctx.magicMcpEndpoint
          });
          if (ctx.consumerProfile) {
            await assertCanUseMemberServers({
              instance: ctx.instance,
              organizationActor: getOwnershipActor(ctx),
              accessTags: ctx.accessTags,
              members
            });
          }
        }

        let magicMcpEndpoint = await magicMcpEndpointService.updateMagicMcpEndpoint({
          auditScope: ctx.auditScope,
          endpoint: ctx.magicMcpEndpoint,
          organizationActor: getOwnershipActor(ctx),
          input: {
            members,
            name: ctx.body.name,
            description: ctx.body.description,
            metadata: ctx.body.metadata,
            enableSkillEditing: ctx.body.enable_skill_editing,
            enableSkillResources: ctx.body.enable_skill_resources,
            skillSelection: await resolveSkillSelection(ctx, ctx.body.skill_selection),
            source: ctx.body.source,
            isOwnerLocked: ctx.body.source === 'explorer' ? true : undefined,
            isOwnerOnlyVisible: ctx.body.source === 'explorer' ? true : undefined
          }
        });

        return magicMcpEndpointPresenter.present(
          await hydrateResourceOwners({
            magicMcpEndpoint,
            portal: ctx.portal
          })
        );
      }),

    addMembers: magicMcpEndpointGroup
      .post(
        instancePath(
          'magic-mcp-endpoints/:magicMcpEndpointId/add-members',
          'magicMcpEndpoints.addMembers'
        ),
        {
          name: 'Add magic MCP endpoint members',
          description:
            'Adds members to a magic MCP endpoint. Members already on the endpoint keep their place and take the new tool filters.'
        }
      )
      .use(
        checkAccess({
          possibleScopes: [
            'instance.provider.session:write',
            'consumer#instance.magic_mcp:write'
          ],
          fineGrainedPolicy: 'deny'
        })
      )
      .body(
        'default',
        v.object({
          members: v.array(magicMcpEndpointMemberValidator, {
            description: 'Members to add to the endpoint.',
            modifiers: [v.minLength(1)]
          })
        })
      )
      .output(magicMcpEndpointPresenter)
      .use(hasFlags(['magic-mcp-enabled']))
      .use(requireConsumerTokenForPublishableKey())
      .do(async ctx => {
        requireConsumerOwnedEndpoint({
          consumerProfile: ctx.consumerProfile,
          magicMcpEndpoint: ctx.magicMcpEndpoint
        });
        await magicMcpEndpointService.checkWriteAccess({
          endpoint: ctx.magicMcpEndpoint,
          instance: ctx.instance,
          accessTags: ctx.accessTags
        });

        let members = resolveMagicMcpEndpointMembers({ members: ctx.body.members }) ?? [];
        if (ctx.consumerProfile) {
          await assertCanUseMemberServers({
            instance: ctx.instance,
            organizationActor: getOwnershipActor(ctx),
            accessTags: ctx.accessTags,
            members
          });
        }

        let magicMcpEndpoint = await magicMcpEndpointService.addMembers({
          organizationActor: getOwnershipActor(ctx),
          auditScope: ctx.auditScope,
          endpoint: ctx.magicMcpEndpoint,
          members
        });

        return magicMcpEndpointPresenter.present(
          await hydrateResourceOwners({
            magicMcpEndpoint,
            portal: ctx.portal
          })
        );
      }),

    removeMembers: magicMcpEndpointGroup
      .post(
        instancePath(
          'magic-mcp-endpoints/:magicMcpEndpointId/remove-members',
          'magicMcpEndpoints.removeMembers'
        ),
        {
          name: 'Remove magic MCP endpoint members',
          description:
            'Removes members from a magic MCP endpoint. IDs that are not members of the endpoint are ignored.'
        }
      )
      .use(
        checkAccess({
          possibleScopes: [
            'instance.provider.session:write',
            'consumer#instance.magic_mcp:write'
          ],
          fineGrainedPolicy: 'deny'
        })
      )
      .body(
        'default',
        v.object({
          member_ids: v.array(v.string(), {
            description: 'IDs of the members to remove.'
          })
        })
      )
      .output(magicMcpEndpointPresenter)
      .use(hasFlags(['magic-mcp-enabled']))
      .use(requireConsumerTokenForPublishableKey())
      .do(async ctx => {
        requireConsumerOwnedEndpoint({
          consumerProfile: ctx.consumerProfile,
          magicMcpEndpoint: ctx.magicMcpEndpoint
        });
        await magicMcpEndpointService.checkWriteAccess({
          endpoint: ctx.magicMcpEndpoint,
          instance: ctx.instance,
          accessTags: ctx.accessTags
        });

        let magicMcpEndpoint = await magicMcpEndpointService.removeMembers({
          auditScope: ctx.auditScope,
          endpoint: ctx.magicMcpEndpoint,
          magicMcpEndpointMemberIds: ctx.body.member_ids
        });

        return magicMcpEndpointPresenter.present(
          await hydrateResourceOwners({
            magicMcpEndpoint,
            portal: ctx.portal
          })
        );
      }),

    addServers: magicMcpEndpointGroup
      .post(
        instancePath(
          'magic-mcp-endpoints/:magicMcpEndpointId/add-servers',
          'magicMcpEndpoints.addServers'
        ),
        {
          name: 'Add servers to magic MCP endpoint',
          description: 'Adds magic MCP servers to a magic MCP endpoint.'
        }
      )
      .use(
        checkAccess({
          possibleScopes: [
            'instance.provider.session:write',
            'consumer#instance.magic_mcp:write'
          ],
          fineGrainedPolicy: 'deny'
        })
      )
      .body(
        'default',
        v.object({
          magic_mcp_servers: v.optional(
            v.array(magicMcpEndpointServerValidator, {
              description: 'Servers to add to the endpoint.'
            })
          )
        })
      )
      .output(magicMcpEndpointPresenter)
      .use(hasFlags(['magic-mcp-enabled']))
      .use(requireConsumerTokenForPublishableKey())
      .do(async ctx => {
        requireConsumerOwnedEndpoint({
          consumerProfile: ctx.consumerProfile,
          magicMcpEndpoint: ctx.magicMcpEndpoint
        });
        await magicMcpEndpointService.checkWriteAccess({
          endpoint: ctx.magicMcpEndpoint,
          instance: ctx.instance,
          accessTags: ctx.accessTags
        });

        let servers =
          resolveMagicMcpEndpointServers({
            magicMcpServer: ctx.body.magic_mcp_servers,
            required: true
          }) ?? [];

        if (ctx.consumerProfile) {
          await Promise.all(
            servers.map(server =>
              magicMcpServerService.getMagicMcpServerById({
                instance: ctx.instance,
                organizationActor: getOwnershipActor(ctx),
                magicMcpServerId: server.magicMcpServerId,
                accessTags: ctx.accessTags
              })
            )
          );
        }

        let magicMcpEndpoint = await magicMcpEndpointService.addServersToEndpoint({
          organizationActor: getOwnershipActor(ctx),
          auditScope: ctx.auditScope,
          endpoint: ctx.magicMcpEndpoint,
          servers
        });

        return magicMcpEndpointPresenter.present(
          await hydrateResourceOwners({
            magicMcpEndpoint,
            portal: ctx.portal
          })
        );
      }),

    removeServers: magicMcpEndpointGroup
      .post(
        instancePath(
          'magic-mcp-endpoints/:magicMcpEndpointId/remove-servers',
          'magicMcpEndpoints.removeServers'
        ),
        {
          name: 'Remove servers from magic MCP endpoint',
          description: 'Removes magic MCP servers from a magic MCP endpoint.'
        }
      )
      .use(
        checkAccess({
          possibleScopes: [
            'instance.provider.session:write',
            'consumer#instance.magic_mcp:write'
          ],
          fineGrainedPolicy: 'deny'
        })
      )
      .body(
        'default',
        v.object({
          magic_mcp_server_ids: v.array(v.string(), {
            description: 'Servers to remove from the endpoint.'
          })
        })
      )
      .output(magicMcpEndpointPresenter)
      .use(hasFlags(['magic-mcp-enabled']))
      .use(requireConsumerTokenForPublishableKey())
      .do(async ctx => {
        requireConsumerOwnedEndpoint({
          consumerProfile: ctx.consumerProfile,
          magicMcpEndpoint: ctx.magicMcpEndpoint
        });
        await magicMcpEndpointService.checkWriteAccess({
          endpoint: ctx.magicMcpEndpoint,
          instance: ctx.instance,
          accessTags: ctx.accessTags
        });

        let magicMcpEndpoint = await magicMcpEndpointService.removeServersFromEndpoint({
          auditScope: ctx.auditScope,
          endpoint: ctx.magicMcpEndpoint,
          magicMcpServerIds: ctx.body.magic_mcp_server_ids
        });

        return magicMcpEndpointPresenter.present(
          await hydrateResourceOwners({
            magicMcpEndpoint,
            portal: ctx.portal
          })
        );
      })
  }
);
