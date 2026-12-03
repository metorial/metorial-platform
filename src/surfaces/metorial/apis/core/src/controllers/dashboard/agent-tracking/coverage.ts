import { v } from '@lowerdeck/validation';
import { agentTrackingCoverageService } from '@metorial/module-agent-tracking-query';
import { agentTrackingCoveragePresenter } from '@metorial/presenters';
import { Controller, Path } from '@metorial/rest';
import { rangeOf } from '../../../lib/agentTrackingParams';
import { agentTrackingBasePath, agentTrackingReadGroup, rangeQueryFields } from './readGroup';

export let dashboardAgentTrackingCoverageController = Controller.create(
  {
    name: 'Agent Tracking Coverage',
    description:
      'Coverage is how many of the members with an AI coding tool detected on their devices by Metorial Desktop also send its usage to agent usage.',
    hideInDocs: true
  },
  {
    get: agentTrackingReadGroup
      .get(
        Path(
          `${agentTrackingBasePath}/usage-coverage`,
          'dashboard.instance.agentTracking.usageCoverage.get'
        ),
        {
          name: 'Get coverage',
          description:
            'Returns, per AI tool, how many members with it detected sent usage from it in the range, and who sent none. With Hide Individuals on, it returns only counts of large enough groups, over whole UTC days. Results can be up to a minute old.',
          hideInDocs: true
        }
      )
      .query('default', v.object({ ...rangeQueryFields }))
      .output(agentTrackingCoveragePresenter)
      .do(async ctx => {
        let coverage = await agentTrackingCoverageService.getCoverage({
          organization: ctx.organization,
          project: ctx.project,
          instance: ctx.instance,
          range: rangeOf(ctx.query)
        });

        return agentTrackingCoveragePresenter.present({ coverage });
      })
  }
);
