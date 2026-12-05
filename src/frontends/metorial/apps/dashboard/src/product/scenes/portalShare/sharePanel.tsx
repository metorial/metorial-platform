import { renderWithLoader } from '@metorial/data-hooks';
import { Paths } from '@metorial/frontend-config';
import {
  useCurrentInstance,
  useCurrentOrganization,
  useCurrentProject,
  usePortalConsumerGroups
} from '@metorial/state';
import { Select, Switch, confirm, theme } from '@metorial/ui';
import { RiGroupLine, RiInformationLine } from '@remixicon/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import {
  AccessIconAvatar,
  AccessList,
  AccessMuted,
  AccessRowInfo,
  AccessRowName,
  AccessSelectWrap,
  AccessTruncate,
  accessSubjectAvatar
} from '../accessList';
import {
  PortalShareTargetItem,
  displayConsumerGroupName,
  personalGroupEmail,
  usePortalShareTargets,
  type PortalShareTargetOption
} from './shareTargets';
import {
  useIntegrationShareTemplates,
  useResourcePortalShare,
  type PortalShareResource,
  type PortalShareTarget
} from './useResourcePortalShare';

export type PortalShareResourcePortal = { id: string; name: string };

let Wrapping = styled(AccessMuted)`
  white-space: normal;

  a {
    color: ${theme.colors.foreground};
    text-decoration: underline;
  }
`;

let Section = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  border-top: 1px solid ${theme.colors.gray300};
`;

let ConnectionSection = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid ${theme.colors.gray300};
  background: ${theme.colors.gray100};
  color: ${theme.colors.gray700};

  svg {
    flex: 0 0 auto;
    margin-top: 1px;
  }
`;

let SectionTitle = styled.div`
  font-size: 13px;
  font-weight: 600;
  color: ${theme.colors.foreground};
`;

let grantLevelItems = [
  { id: 'use', label: 'Can use' },
  { id: 'none', label: 'Remove' }
];

let everyoneLevelItems = [
  { id: 'use', label: 'Can use' },
  { id: 'none', label: 'No access' }
];

let resourceNoun = (resource: PortalShareResource) =>
  resource.type == 'integration' ? 'integration' : 'Magic MCP server';

let ShareBody = (p: {
  instanceId: string;
  portal: PortalShareResourcePortal;
  resource: PortalShareResource;
  target: PortalShareTarget;
}) => {
  let organization = useCurrentOrganization();
  let project = useCurrentProject();
  let instance = useCurrentInstance();
  let share = useResourcePortalShare({
    instanceId: p.instanceId,
    portalId: p.portal.id,
    resource: p.resource,
    target: p.target
  });
  let groups = usePortalConsumerGroups(p.instanceId, p.portal.id, {
    limit: 100,
    order: 'asc'
  });
  let [busyGroupId, setBusyGroupId] = useState<string | null>(null);

  let everyoneGroup = groups.data?.items.find(group => group.isDefault);
  let everyoneGrant = share.grants.find(grant => grant.consumerGroup.isDefault);
  let rows = share.grants.filter(grant => !grant.consumerGroup.isDefault);
  let grantedGroupIds = new Set(share.grants.map(grant => grant.consumerGroup.id));

  let withBusy = async (consumerGroupId: string, action: () => Promise<unknown>) => {
    setBusyGroupId(consumerGroupId);
    await action();
    setBusyGroupId(null);
  };

  let removeGrant = (grant: (typeof share.grants)[number]) =>
    confirm({
      title: 'Remove Access',
      description: `${displayConsumerGroupName(grant.consumerGroup.name)} will lose access to ${p.resource.name} in ${p.portal.name}.`,
      confirmText: 'Remove',
      onConfirm: () => withBusy(grant.consumerGroup.id, () => share.revoke(grant.id))
    });

  return renderWithLoader(share.loaders)(() => (
    <>
      <AccessList<PortalShareTargetOption>
        addLabel="Add access groups or people"
        addDisabled={share.isGranting}
        provider={({ searchQuery }) =>
          usePortalShareTargets({
            instanceId: p.instanceId,
            portalId: p.portal.id,
            searchQuery,
            excludeGroupIds: grantedGroupIds
          })
        }
        renderItem={item => <PortalShareTargetItem item={item} />}
        onAdd={option =>
          withBusy(option.consumerGroupId, () => share.grant(option.consumerGroupId))
        }
        rows={rows.map(grant => {
          let email = personalGroupEmail(grant.consumerGroup.name);
          let name = displayConsumerGroupName(grant.consumerGroup.name);

          return {
            id: grant.id,
            name,
            pill: email ? undefined : 'Access Group',
            description: email ? 'Person' : grant.consumerGroup.description || 'Access Group',
            avatar: accessSubjectAvatar({
              kind: email ? 'person' : 'group',
              id: grant.consumerGroup.id,
              name
            }),
            level: 'use',
            busy: busyGroupId == grant.consumerGroup.id
          };
        })}
        levels={grantLevelItems}
        onLevelChange={(row, level) => {
          let grant = rows.find(item => item.id == row.id);
          if (grant && level == 'none') removeGrant(grant);
        }}
        emptyText="No access groups or people added yet."
      />

      {everyoneGroup && (
        <Section>
          <AccessIconAvatar>
            <RiGroupLine size={18} />
          </AccessIconAvatar>
          <AccessRowInfo>
            <AccessRowName>
              <AccessTruncate>Everyone at {p.portal.name}</AccessTruncate>
            </AccessRowName>
            <AccessMuted>Anyone with a portal account</AccessMuted>
          </AccessRowInfo>
          <AccessSelectWrap>
            <Select
              label="Access for everyone"
              hideLabel
              size="2"
              value={everyoneGrant ? 'use' : 'none'}
              disabled={busyGroupId == everyoneGroup.id || share.isGranting}
              items={everyoneLevelItems}
              onChange={value => {
                if (value == 'use' && !everyoneGrant) {
                  withBusy(everyoneGroup.id, () => share.grant(everyoneGroup.id));
                }
                if (value == 'none' && everyoneGrant) removeGrant(everyoneGrant);
              }}
            />
          </AccessSelectWrap>
        </Section>
      )}

      <ConnectionSection>
        <RiInformationLine size={14} />
        {p.resource.type == 'integration' ? (
          <Wrapping>
            Each person connects with their own account. Want everyone to share one login?{' '}
            <Link
              to={Paths.instance.magicMcp.servers(
                organization.data,
                project.data,
                instance.data
              )}
            >
              Create a Magic MCP server
            </Link>{' '}
            and share that instead.
          </Wrapping>
        ) : (
          <Wrapping>
            Shared connection. Everyone with access uses the connection configured on this
            server.
          </Wrapping>
        )}
      </ConnectionSection>

      <Section>
        <AccessRowInfo>
          <SectionTitle>Show in portal catalog</SectionTitle>
          <Wrapping>
            {!share.listing
              ? `Added to the ${p.portal.name} catalog when you first share it.`
              : share.listing.isDiscoverable
                ? `Everyone at ${p.portal.name} can find this ${resourceNoun(p.resource)} and request access.`
                : `Only people with access see this ${resourceNoun(p.resource)}.`}
          </Wrapping>
        </AccessRowInfo>
        <Switch
          hideLabel
          label="Show in portal catalog"
          checked={share.listing ? share.listing.isDiscoverable : true}
          disabled={!share.listing || share.mutators.updateListing.isLoading}
          onCheckedChange={checked => share.setDiscoverable(!!checked)}
        />
      </Section>

      <div>
        <share.mutators.createTemplate.RenderError />
        <share.mutators.createAccess.RenderError />
        <share.mutators.deleteAccess.RenderError />
        <share.mutators.updateListing.RenderError />
      </div>
    </>
  ));
};

let IntegrationShareBody = (p: {
  instanceId: string;
  portal: PortalShareResourcePortal;
  resource: PortalShareResource;
}) => {
  let templates = useIntegrationShareTemplates(p.instanceId, p.resource);

  return renderWithLoader({ templates })(({ templates }) => (
    <ShareBody
      {...p}
      target={{
        type: 'provider_template',
        providerTemplateIds: templates.data.map(template => template.id)
      }}
    />
  ));
};

export let PortalResourceShareBody = (p: {
  instanceId: string;
  portal: PortalShareResourcePortal;
  resource: PortalShareResource;
}) =>
  p.resource.type == 'integration' ? (
    <IntegrationShareBody {...p} />
  ) : (
    <ShareBody {...p} target={{ type: 'magic_mcp_server', magicMcpServerId: p.resource.id }} />
  );
