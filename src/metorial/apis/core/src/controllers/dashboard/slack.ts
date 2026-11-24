import { forbiddenError, ServiceError } from '@lowerdeck/error';
import { Paginator } from '@lowerdeck/pagination';
import { v } from '@lowerdeck/validation';
import { isSlackConfigured, slackInstallationService } from '@metorial/module-slack';
import {
  slackAuthorizationPresenter,
  slackInstallationPresenter,
  slackStatusPresenter
} from '@metorial/presenters';
import { Controller, Path } from '@metorial/rest';
import { requireParam } from '../../lib/requireParam';
import { checkAccess } from '../../middleware/checkAccess';
import { isDashboardGroup } from '../../middleware/isDashboard';
import { organizationGroup } from '../../middleware/organizationGroup';

let slackGroup = organizationGroup.use(isDashboardGroup());

let requireMember = <Member>(member: Member | null | undefined) => {
  if (!member) {
    throw new ServiceError(
      forbiddenError({ message: 'Only organization members can install Slack' })
    );
  }

  return member;
};

let installationGroup = slackGroup.use(async ctx => {
  let slackInstallation = await slackInstallationService.getInstallation({
    organization: ctx.organization,
    installationId: requireParam(ctx.params, 'slackInstallationId')
  });

  return { slackInstallation };
});

export let dashboardOrganizationSlackController = Controller.create(
  {
    name: 'Slack installations',
    description: 'Install Metorial in Slack workspaces'
  },
  {
    getStatus: slackGroup
      .get(
        Path(
          '/dashboard/organizations/:organizationId/slack/status',
          'dashboard.organizations.slack.status.get'
        ),
        {
          name: 'Get Slack status',
          description: 'Check whether Metorial can be installed in Slack.',
          agentAccess: 'deny'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization:read'] }))
      .output(slackStatusPresenter)
      .do(async () => slackStatusPresenter.present({ configured: isSlackConfigured() })),

    list: slackGroup
      .get(
        Path(
          '/dashboard/organizations/:organizationId/slack/installations',
          'dashboard.organizations.slack.installations.list'
        ),
        {
          name: 'List Slack installations',
          description: 'List the Slack workspaces where Metorial is installed.',
          agentAccess: 'deny'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization:read'] }))
      .outputList(slackInstallationPresenter)
      .do(async ctx => {
        let installations = await slackInstallationService.listInstallations({
          organization: ctx.organization
        });

        return Paginator.present(
          { items: installations, pagination: { hasNextPage: false, hasPreviousPage: false } },
          installation => slackInstallationPresenter.present({ installation })
        );
      }),

    start: slackGroup
      .post(
        Path(
          '/dashboard/organizations/:organizationId/slack/installations/start',
          'dashboard.organizations.slack.installations.start'
        ),
        {
          name: 'Start Slack installation',
          description:
            'Start installing Metorial in a Slack workspace. Send the user to the returned URL.',
          agentAccess: 'deny'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization:write'] }))
      .output(slackAuthorizationPresenter)
      .do(async ctx => {
        let { url } = await slackInstallationService.startInstall({
          organization: ctx.organization,
          member: requireMember(ctx.member)
        });

        return slackAuthorizationPresenter.present({ url });
      }),

    complete: slackGroup
      .post(
        Path(
          '/dashboard/organizations/:organizationId/slack/installations/complete',
          'dashboard.organizations.slack.installations.complete'
        ),
        {
          name: 'Complete Slack installation',
          description: 'Finish installing Metorial in Slack after Slack redirected back.',
          agentAccess: 'deny'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization:write'] }))
      .body(
        'default',
        v.object({
          code: v.string({ description: 'The authorization code Slack returned' }),
          state: v.string({ description: 'The state Slack returned' })
        })
      )
      .output(slackInstallationPresenter)
      .do(async ctx => {
        let installation = await slackInstallationService.completeInstall({
          organization: ctx.organization,
          member: requireMember(ctx.member),
          auditScope: ctx.auditScope,
          code: ctx.body.code,
          state: ctx.body.state
        });

        return slackInstallationPresenter.present({ installation });
      }),

    delete: installationGroup
      .delete(
        Path(
          '/dashboard/organizations/:organizationId/slack/installations/:slackInstallationId',
          'dashboard.organizations.slack.installations.delete'
        ),
        {
          name: 'Disconnect Slack installation',
          description:
            'Disconnect Metorial from a Slack workspace. Everyone in the workspace loses access to it.',
          agentAccess: 'deny'
        }
      )
      .use(checkAccess({ possibleScopes: ['organization:write'] }))
      .output(slackInstallationPresenter)
      .do(async ctx => {
        let installation = await slackInstallationService.disconnect({
          organization: ctx.organization,
          installation: ctx.slackInstallation,
          auditScope: ctx.auditScope
        });

        return slackInstallationPresenter.present({ installation });
      })
  }
);
