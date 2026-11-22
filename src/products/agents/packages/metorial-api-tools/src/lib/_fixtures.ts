import { introspectType, v } from '@lowerdeck/validation';
import { Controller, Group, Path } from '@metorial/rest/src/controller';

let group = Group.create<any>();

let presenter = (name: string) => ({
  introspect: () => ({
    name,
    object: introspectType(v.object({ id: v.string() }))
  })
});

export let createFakeVersion = () => {
  let things = Controller.create(
    { name: 'Things', description: 'A thing is something you can manage. It has an owner.' },
    {
      list: group
        .get(Path('/things', 'things.list'), {
          name: 'List things',
          description: 'Returns a list of things.'
        })
        .query(
          'default',
          v.intersection([
            v.object({ limit: v.optional(v.number()) }),
            v.object({
              status: v.optional(v.enumOf(['active', 'archived']), {
                description: 'Filter by status'
              })
            })
          ])
        )
        .output(presenter('Thing'), 'list'),

      get: group
        .get(Path('/things/:thingId', 'things.get'), {
          name: 'Get thing',
          description: 'Retrieves a thing.'
        })
        .output(presenter('Thing')),

      create: group
        .post(Path('/things', 'things.create'), {
          name: 'Create thing',
          description: 'Creates a thing.'
        })
        .body(
          'default',
          v.object({
            name: v.string({ description: 'Display name' }),
            tags: v.optional(v.array(v.string())),
            config: v.optional(v.record(v.string())),
            note: v.nullable(v.string())
          })
        )
        .output(presenter('Thing')),

      search: group
        .post(Path('/things/search', 'things.search'), {
          name: 'Search things',
          description: 'Searches things.'
        })
        .body('default', v.object({ query: v.string() }))
        .output(presenter('Thing')),

      rotate: group
        .post(Path('/things/:thingId/rotate', 'things.rotate'), {
          name: 'Rotate thing',
          description: 'Rotates the thing secret.'
        })
        .output(presenter('Thing')),

      update: group
        .patch(Path('/things/:thingId', 'things.update'), {
          name: 'Update thing',
          description: 'Updates a thing.'
        })
        .body('default', v.object({ name: v.optional(v.string()) }))
        .output(presenter('Thing')),

      remove: group
        .delete(Path('/things/:thingId', 'things.delete'), {
          name: 'Delete thing',
          description: 'Deletes a thing.'
        })
        .output(presenter('Thing')),

      secret: group
        .get(Path('/things/:thingId/secret', 'things.secret'), {
          name: 'Get thing secret',
          description: 'Returns the secret.',
          confidential: true
        })
        .output(presenter('Thing')),

      hidden: group
        .get(Path('/things/hidden', 'things.hidden'), {
          name: 'Hidden',
          description: 'Hidden.',
          hideInDocs: true
        })
        .output(presenter('Thing'))
    }
  );

  let agentRules = Controller.create(
    { name: 'Org', description: 'Organization controls.' },
    {
      denied: group
        .get(Path('/dashboard/denied', 'dashboard.denied.get'), {
          name: 'Denied',
          description: 'Never for agents.',
          agentAccess: 'deny'
        })
        .output(presenter('Denied')),

      usage: group
        .get(Path('/dashboard/usage', 'dashboard.usage.timeline'), {
          name: 'Usage timeline',
          description: 'Usage over time.',
          agentAccess: 'dashboard_allowlisted'
        })
        .output(presenter('Usage')),

      other: group
        .get(Path('/dashboard/other', 'dashboard.other.get'), {
          name: 'Other settings',
          description: 'Some settings.',
          agentAccess: 'dashboard_allowlisted'
        })
        .output(presenter('Other')),

      change: group
        .patch(Path('/dashboard/other', 'dashboard.other.update'), {
          name: 'Update other settings',
          description: 'Changes settings.',
          agentAccess: 'dashboard_allowlisted'
        })
        .body('default', v.object({ value: v.string() }))
        .output(presenter('Other'))
    }
  );

  let conversations = Controller.create(
    { name: 'Conversations', description: 'The agent itself.' },
    {
      create: group
        .post(Path('/conversations', 'conversations.create'), {
          name: 'Create conversation',
          description: 'Starts a conversation.'
        })
        .output(presenter('Conversation'))
    }
  );

  return {
    apiVersion: 'mt_2025_01_01_dashboard',
    displayVersion: '2025-01-01',
    controller: {
      handlers: { things, agentRules, conversations },
      descriptor: { name: 'root', description: 'root' }
    }
  };
};
