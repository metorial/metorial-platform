import { badRequestError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { skillSyncService } from '@metorial/module-skill-marketplace';
import { Controller, Path } from '@metorial/rest';
import { dateFilterValidator } from '../../../lib/dateFilter';
import { normalizeArrayParam } from '../../../lib/normalizeArrayParam';
import { checkAccess } from '../../../middleware/checkAccess';
import { hasFlags } from '../../../middleware/hasFlags';
import { instanceGroup } from '../../../middleware/instanceGroup';
import { isDashboardGroup } from '../../../middleware/isDashboard';
import { skillSyncPresenter, skillSyncRepositoryChecksPresenter } from '@metorial/presenters';
import { getSkillPluginAccess } from './skillPlugin';

let readScopes = ['instance.skill:read'] as const;
let writeScopes = ['instance.skill:write'] as const;

let statusValidator = v.enumOf(
  [
    'pending',
    'completed',
    'failed',
    'processing',
    'waiting_for_review',
    'canceled'
  ],
  {
    description: 'What stage the sync is in.'
  }
);

export let skillSyncGroup = instanceGroup
  .use(hasFlags(['skills-enabled']))
  .use(isDashboardGroup())
  .use(async ctx => {
    if (!ctx.params.skillSyncId) {
      throw new ServiceError(
        badRequestError({
          message: 'skillSyncId is required',
          description: 'The skillSyncId path parameter is required.'
        })
      );
    }

    let skillSync = await skillSyncService.getSkillSyncById({
      ...(await getSkillPluginAccess(ctx)),
      skillSyncId: ctx.params.skillSyncId
    });

    return { skillSync };
  });

export let skillSyncController = Controller.create(
  {
    name: 'Skill Syncs',
    description:
      'A skill sync is one run propagating a skill plugin or marketplace to its linked repositories.',
    hideInDocs: true
  },
  {
    list: instanceGroup
      .get(
        Path(
          '/dashboard/instances/:instanceId/skill-syncs',
          'dashboard.instance.skills.syncs.list'
        ),
        {
          name: 'List skill syncs',
          description: 'Returns a paginated list of skill syncs.',
          agentAccess: 'deny'
        }
      )
      .use(hasFlags(['skills-enabled']))
      .use(isDashboardGroup())
      .use(checkAccess({ possibleScopes: [...readScopes] }))
      .outputList(skillSyncPresenter)
      .query(
        'default',
        Paginator.validate(
          v.object({
            id: v.optional(
              v.union([v.string(), v.array(v.string())], {
                description: 'Only return syncs with these IDs.'
              })
            ),
            skill_marketplace_id: v.optional(
              v.union([v.string(), v.array(v.string())], {
                description: 'Only return syncs for one of these marketplaces.'
              })
            ),
            skill_plugin_id: v.optional(
              v.union([v.string(), v.array(v.string())], {
                description: 'Only return syncs for one of these plugins.'
              })
            ),
            status: v.optional(
              v.union([statusValidator, v.array(statusValidator)], {
                description: 'Only return syncs with one of these statuses.'
              })
            ),
            created_at: dateFilterValidator('skill sync creation time')
          })
        )
      )
      .do(async ctx => {
        let paginator = await skillSyncService.listSkillSyncs({
          ...(await getSkillPluginAccess(ctx)),
          ids: normalizeArrayParam(ctx.query.id),
          skillMarketplaceIds: normalizeArrayParam(ctx.query.skill_marketplace_id),
          skillPluginIds: normalizeArrayParam(ctx.query.skill_plugin_id),
          statuses: normalizeArrayParam(ctx.query.status),
          createdAt: ctx.query.created_at
        });
        let list = await paginator.run(ctx.query);

        return Paginator.present(list, skillSync => skillSyncPresenter.present({ skillSync }));
      }),

    get: skillSyncGroup
      .get(
        Path(
          '/dashboard/instances/:instanceId/skill-syncs/:skillSyncId',
          'dashboard.instance.skills.syncs.get'
        ),
        {
          name: 'Get skill sync',
          description: 'Retrieves a skill sync.',
          agentAccess: 'deny'
        }
      )
      .use(checkAccess({ possibleScopes: [...readScopes] }))
      .output(skillSyncPresenter)
      .do(async ctx => skillSyncPresenter.present({ skillSync: ctx.skillSync })),

    repositoryChecks: skillSyncGroup
      .get(
        Path(
          '/dashboard/instances/:instanceId/skill-syncs/:skillSyncId/repository-checks',
          'dashboard.instance.skills.syncs.repositoryChecks'
        ),
        {
          name: 'Get skill sync repository checks',
          description: 'Returns the latest repository checks and review requirements.',
          hideInDocs: true,
          agentAccess: 'deny'
        }
      )
      .use(checkAccess({ possibleScopes: [...readScopes] }))
      .output(skillSyncRepositoryChecksPresenter)
      .do(async ctx => {
        let repositoryChecks = await skillSyncService.getSkillSyncRepositoryChecks({
          ...(await getSkillPluginAccess(ctx)),
          skillSyncId: ctx.skillSync.id
        });

        return skillSyncRepositoryChecksPresenter.present({ repositoryChecks });
      }),

    force: skillSyncGroup
      .post(
        Path(
          '/dashboard/instances/:instanceId/skill-syncs/:skillSyncId/force',
          'dashboard.instance.skills.syncs.force'
        ),
        {
          name: 'Force skill sync',
          description:
            'Starts a new sync of the same marketplace or plugin and sends it to every linked repository, even if nothing changed.',
          agentAccess: 'deny'
        }
      )
      .use(checkAccess({ possibleScopes: [...writeScopes] }))
      .body(
        'default',
        v.object({
          allow_mass_delete: v.optional(
            v.boolean({
              name: 'allow_mass_delete',
              description:
                "Let the new sync delete repository files Metorial didn't expect, past the deletion guard. Only for marketplaces and plugins on manifest storage."
            })
          )
        })
      )
      .output(skillSyncPresenter)
      .do(async ctx => {
        let skillSync = await skillSyncService.forceSkillSync({
          ...(await getSkillPluginAccess(ctx)),
          skillSyncId: ctx.skillSync.id,
          allowMassDelete: ctx.body.allow_mass_delete
        });

        return skillSyncPresenter.present({ skillSync });
      })
  }
);
