import type {
  DashboardInstanceSlackInstallationsListOutput,
  DashboardInstanceSlackLinksCompleteBody,
  DashboardInstanceSlackLinksListOutput,
  DashboardInstanceSlackLinksStartBody,
  DashboardInstanceSlackLinksUpdateBody,
  DashboardOrganizationsSlackInstallationsCompleteBody,
  DashboardOrganizationsSlackInstallationsListOutput
} from '@metorial/dashboard-sdk';
import { createLoader } from '@metorial/data-hooks';
import { createBaseConfigHook } from '../../config/createBaseConfigHook';
import { withAuth } from '../../user';

export type SlackLink =
  DashboardInstanceSlackLinksListOutput['items'][number];
export type SlackWorkspace =
  DashboardInstanceSlackInstallationsListOutput['items'][number];
export type SlackInstallation =
  DashboardOrganizationsSlackInstallationsListOutput['items'][number];

export let useOrganizationSlackConfig = createBaseConfigHook('slack');

type InstanceScope = { organizationId: string; instanceId: string };

let instanceScope = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined
) => (organizationId && instanceId ? { organizationId, instanceId } : null);

export let slackStatusLoader = createLoader({
  name: 'slackStatus',
  parents: [],
  fetch: (i: InstanceScope) => withAuth(sdk => sdk.slack.status.get(i.instanceId)),
  mutators: {}
});

export let useSlackStatus = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined
) => slackStatusLoader.use(instanceScope(organizationId, instanceId));

export let slackInstallationsLoader = createLoader({
  name: 'slackInstallations',
  parents: [],
  fetch: (i: InstanceScope) =>
    withAuth(sdk => sdk.slack.installations.list(i.instanceId)),
  mutators: {}
});

export let useSlackInstallations = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined
) => slackInstallationsLoader.use(instanceScope(organizationId, instanceId));

export let slackLinksLoader = createLoader({
  name: 'slackLinks',
  parents: [],
  fetch: (i: InstanceScope) => withAuth(sdk => sdk.slack.links.list(i.instanceId)),
  mutators: {}
});

export let useSlackLinks = (
  organizationId: string | null | undefined,
  instanceId: string | null | undefined
) => slackLinksLoader.use(instanceScope(organizationId, instanceId));

export let useStartSlackLink = slackLinksLoader.createExternalMutator(
  (i: DashboardInstanceSlackLinksStartBody & { instanceId: string }) =>
    withAuth(sdk => sdk.slack.links.start(i.instanceId, { hint: i.hint }))
);

export let useCompleteSlackLink = slackLinksLoader.createExternalMutator(
  (i: DashboardInstanceSlackLinksCompleteBody & { instanceId: string }) =>
    withAuth(sdk =>
      sdk.slack.links.complete(i.instanceId, { code: i.code, state: i.state })
    )
);

export let useUpdateSlackLink = slackLinksLoader.createExternalMutator(
  (
    i: DashboardInstanceSlackLinksUpdateBody & {
      instanceId: string;
      slackLinkId: string;
    }
  ) =>
    withAuth(sdk =>
      sdk.slack.links.update(i.instanceId, i.slackLinkId, {
        assistant: i.assistant
      })
    )
);

export let useDeleteSlackLink = slackLinksLoader.createExternalMutator(
  (i: { instanceId: string; slackLinkId: string }) =>
    withAuth(sdk => sdk.slack.links.delete(i.instanceId, i.slackLinkId))
);

export let organizationSlackStatusLoader = createLoader({
  name: 'organizationSlackStatus',
  parents: [],
  fetch: (i: { organizationId: string }) =>
    withAuth(sdk => sdk.organizations.slack.status.get(i.organizationId)),
  mutators: {}
});

export let useOrganizationSlackStatus = (organizationId: string | null | undefined) =>
  organizationSlackStatusLoader.use(organizationId ? { organizationId } : null);

export let organizationSlackInstallationsLoader = createLoader({
  name: 'organizationSlackInstallations',
  parents: [],
  fetch: (i: { organizationId: string }) =>
    withAuth(sdk => sdk.organizations.slack.installations.list(i.organizationId)),
  mutators: {}
});

export let useOrganizationSlackInstallations = (organizationId: string | null | undefined) =>
  organizationSlackInstallationsLoader.use(organizationId ? { organizationId } : null);

export let useStartOrganizationSlackInstallation =
  organizationSlackInstallationsLoader.createExternalMutator((i: { organizationId: string }) =>
    withAuth(sdk => sdk.organizations.slack.installations.start(i.organizationId))
  );

export let useCompleteOrganizationSlackInstallation =
  organizationSlackInstallationsLoader.createExternalMutator(
    (
      i: DashboardOrganizationsSlackInstallationsCompleteBody & {
        organizationId: string;
      }
    ) =>
      withAuth(sdk =>
        sdk.organizations.slack.installations.complete(i.organizationId, {
          code: i.code,
          state: i.state
        })
      )
  );

export let useDeleteOrganizationSlackInstallation =
  organizationSlackInstallationsLoader.createExternalMutator(
    (i: { organizationId: string; slackInstallationId: string }) =>
      withAuth(sdk =>
        sdk.organizations.slack.installations.delete(
          i.organizationId,
          i.slackInstallationId
        )
      )
  );
