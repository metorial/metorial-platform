import { v } from '@lowerdeck/validation';
import { getConfig } from '@metorial/config';
import type { MagicMcpEndpointMember } from '@metorial/db';
import { Presenter } from '@metorial/presenter';
import { presentOwnerActor, presentResourceSource, resourceAccessSchema } from '../../_shared';
import { magicMcpEndpointType } from '../../../types';
import { v1ConsumerIntegrationEndpointPresenter } from './consumerOwnership';
import { getCachedPortalConnectUrl } from './portalConnectUrl';
import { v1MagicMcpServerPreview } from './magicMcpServerPreview';

let endpointToolFilterSchema = v.union([
  v.object({
    type: v.literal('tool_keys'),
    keys: v.array(v.string())
  }),
  v.object({
    type: v.literal('tool_categories'),
    keys: v.array(v.string())
  }),
  v.object({
    type: v.literal('tool_regex'),
    pattern: v.string()
  }),
  v.object({
    type: v.literal('resource_regex'),
    pattern: v.string()
  }),
  v.object({
    type: v.literal('resource_uris'),
    uris: v.array(v.string())
  }),
  v.object({
    type: v.literal('prompt_keys'),
    keys: v.array(v.string())
  }),
  v.object({
    type: v.literal('prompt_regex'),
    pattern: v.string()
  })
]);

let endpointToolFiltersSchema = v.nullable(
  v.union([endpointToolFilterSchema, v.array(endpointToolFilterSchema)])
);

let skillSelectionSchema = v.union(
  [
    v.object({
      type: v.literal('all', {
        description: 'Every skill the consumer has access to is exposed.'
      })
    }),
    v.object({
      type: v.literal('selected', {
        description: 'Only the listed skills and the skills in the listed groups are exposed.'
      }),
      skill_ids: v.array(v.string(), { description: 'IDs of the selected skills.' }),
      skill_group_ids: v.array(v.string(), {
        description: 'IDs of the selected skill groups.'
      })
    })
  ],
  {
    description:
      'Which skills the endpoint exposes, both as skill resources and through the skill editing tools.'
  }
);

let presentSkillSelection = (endpoint: {
  skillSelectionType: 'all' | 'selected';
  skillSelections: {
    skill: { id: string } | null;
    skillGroup: { id: string } | null;
  }[];
}) => {
  if (endpoint.skillSelectionType === 'all') return { type: 'all' as const };

  return {
    type: 'selected' as const,
    skill_ids: endpoint.skillSelections.flatMap(selection =>
      selection.skill ? [selection.skill.id] : []
    ),
    skill_group_ids: endpoint.skillSelections.flatMap(selection =>
      selection.skillGroup ? [selection.skillGroup.id] : []
    )
  };
};

let endpointServerSchema = v.intersection([
  v1MagicMcpServerPreview.schema,
  v.object({
    tool_filters: endpointToolFiltersSchema
  })
]);

let endpointMemberSchema = v.object({
  object: v.literal('magic_mcp.endpoint.member', {
    description: 'String representing the object’s type.'
  }),
  id: v.string({ description: 'Unique ID.', examples: ['mgepm_0mb6z6c0QlHSbzT4E2QNxf'] }),
  type: v.enumOf(['magic_mcp_server'], {
    description: 'What the member routes to. `magic_mcp_server` members route to a magic MCP server.'
  }),
  magic_mcp_server: v1MagicMcpServerPreview.schema,
  tool_filters: v.nullable(
    v.union([endpointToolFilterSchema, v.array(endpointToolFilterSchema)]),
    {
      description:
        "Limits which of the member's tools the endpoint exposes. `null` exposes all of them."
    }
  )
});

type PresentableEndpointMember = {
  id: string;
  type: MagicMcpEndpointMember['type'];
  toolFilters: MagicMcpEndpointMember['toolFilters'];
  magicMcpServer: Parameters<typeof v1MagicMcpServerPreview>[0] | null;
};

type PresentableServerMember = PresentableEndpointMember & {
  type: 'magic_mcp_server';
  magicMcpServer: Parameters<typeof v1MagicMcpServerPreview>[0];
};

// Endpoints created before members existed keep their server links until the members backfill
// reaches them.
let getEndpointMembers = (endpoint: {
  members: PresentableEndpointMember[];
  servers: {
    id: string;
    toolFilters: MagicMcpEndpointMember['toolFilters'];
    magicMcpServer: Parameters<typeof v1MagicMcpServerPreview>[0];
  }[];
}): PresentableServerMember[] => {
  if (endpoint.members.length) {
    return endpoint.members.filter(
      (member): member is PresentableServerMember =>
        member.type === 'magic_mcp_server' && !!member.magicMcpServer
    );
  }

  return endpoint.servers.map(server => ({
    id: server.id,
    type: 'magic_mcp_server' as const,
    toolFilters: server.toolFilters,
    magicMcpServer: server.magicMcpServer
  }));
};

export let v1MagicMcpEndpointPresenter = Presenter.create(magicMcpEndpointType)
  .presenter(async ({ magicMcpEndpoint, portal }) => {
    let portalConnectUrl = portal ? await getCachedPortalConnectUrl(portal) : null;

    return {
      object: 'magic_mcp.endpoint' as const,
      id: magicMcpEndpoint.id,
      status: magicMcpEndpoint.status,
      slug: magicMcpEndpoint.slug,
      url: portalConnectUrl
        ? `${portalConnectUrl}/${magicMcpEndpoint.slug}`
        : `${getConfig().urls.connectUrl}/connect/magic/${magicMcpEndpoint.slug}`,
      members: getEndpointMembers(magicMcpEndpoint).map(member => ({
        object: 'magic_mcp.endpoint.member' as const,
        id: member.id,
        type: member.type,
        magic_mcp_server: v1MagicMcpServerPreview(member.magicMcpServer),
        tool_filters: member.toolFilters ?? null
      })),
      servers: getEndpointMembers(magicMcpEndpoint).map(member => ({
        ...v1MagicMcpServerPreview(member.magicMcpServer),
        tool_filters: member.toolFilters ?? null
      })),
      name: magicMcpEndpoint.name,
      description: magicMcpEndpoint.description,
      metadata: magicMcpEndpoint.metadata,
      enable_skill_editing: magicMcpEndpoint.enableSkillEditing,
      enable_skill_resources: magicMcpEndpoint.enableSkillResources,
      skill_selection: presentSkillSelection(magicMcpEndpoint),
      access: {
        source: presentResourceSource(magicMcpEndpoint.source),
        type: magicMcpEndpoint.isOwnerLocked ? ('owner_locked' as const) : ('public' as const),
        visibility: magicMcpEndpoint.isOwnerOnlyVisible
          ? ('owner' as const)
          : ('anyone' as const),
        owner: presentOwnerActor(magicMcpEndpoint.ownerActor)
      },
      created_at: magicMcpEndpoint.createdAt,
      updated_at: magicMcpEndpoint.updatedAt
    };
  })
  .schema(
    v.object({
      object: v.literal('magic_mcp.endpoint', {
        description: 'String representing the object’s type.'
      }),
      id: v.string({ description: 'Unique ID.' }),
      status: v.enumOf(['active', 'archived', 'deleted'], {
        description:
          '`archived` once you delete the endpoint. Archived endpoints stay listable.'
      }),
      slug: v.string({
        description: 'URL-safe name, unique within the instance.',
        examples: ['my-endpoint']
      }),
      url: v.string({ description: 'Connection URL for the endpoint.' }),
      members: v.array(endpointMemberSchema, {
        description: 'What the endpoint routes to, in the order they were added.'
      }),
      servers: v.array(endpointServerSchema, {
        description:
          'Servers the endpoint routes to. The `magic_mcp_server` entries of `members`.'
      }),
      name: v.nullable(v.string({ description: 'Display name.' })),
      description: v.nullable(v.string({ description: 'Free-text description.' })),
      metadata: v.record(v.any(), {
        description: 'Custom data you attach to identify or organize this record.'
      }),
      enable_skill_editing: v.boolean({
        description:
          'Whether consumers connecting through this endpoint with a consumer magic MCP token get tools to read and edit the skills they have access to. The tools are hidden while skills are disabled for the instance.',
        examples: [false]
      }),
      enable_skill_resources: v.boolean({
        description:
          'Whether consumers connecting through this endpoint with a consumer magic MCP token can read the skills they have access to over MCP, as skill:// resources with skills/list and skills/get. Skills are hidden while skills are disabled for the instance.',
        examples: [false]
      }),
      skill_selection: skillSelectionSchema,
      access: resourceAccessSchema,
      created_at: v.date({ description: 'Creation time.' }),
      updated_at: v.date({ description: 'Last update time.' })
    })
  )
  .build();

export let consumerMagicMcpEndpointPresenter = Presenter.create(magicMcpEndpointType)
  .presenter(async ({ magicMcpEndpoint, portal }, opts) => {
    let inner = await v1MagicMcpEndpointPresenter
      .present({ magicMcpEndpoint, portal }, opts)
      .run();

    return {
      ...inner,
      consumer_integration_endpoints: await Promise.all(
        magicMcpEndpoint.consumerIntegrationEndpoints.map(consumerIntegrationEndpoint =>
          v1ConsumerIntegrationEndpointPresenter
            .present({ consumerIntegrationEndpoint }, opts)
            .run()
        )
      )
    };
  })
  .schema(
    v.intersection([
      v1MagicMcpEndpointPresenter.schema,
      v.object({
        consumer_integration_endpoints: v.array(v1ConsumerIntegrationEndpointPresenter.schema)
      })
    ])
  )
  .build();
