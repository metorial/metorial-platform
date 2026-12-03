import type { EntityParam } from '@metorial/frontend-config';
import { Paths } from '@metorial/frontend-config';
import { AppLayout, OssApplicationLayoutNav } from '@metorial/layout';
import {
  lastInstanceIdStore,
  useCurrentInstance,
  useCurrentOrganization,
  useDashboardFlags,
  useOrganizationScopes
} from '@metorial/state';
import {
  RiBriefcase4Line,
  RiChat3Line,
  RiChatVoiceAiLine,
  RiDatabase2Line,
  RiFileList3Line,
  RiGitMergeLine,
  RiGlobalLine,
  RiGroupLine,
  RiHardDrive3Line,
  RiHome6Line,
  RiInstanceLine,
  RiKey2Line,
  RiLineChartLine,
  RiMessage3Line,
  RiRouteLine,
  RiSettings3Line,
  RiFilter3Line,
  RiShieldCheckLine,
  RiSpeedUpLine,
  RiColorFilterAiLine,
  RiListCheck2,
  RiPlugLine,
  RiRssLine,
  RiShieldKeyholeLine,
  RiFlowChart,
  RiStackLine,
  RiFolderLine,
  RiStore2Line,
  RiCompassDiscoverLine,
  RiFileChartLine,
  RiMoneyDollarCircleLine,
  RiPlug2Line,
  RiRadarLine,
  RiTerminalBoxLine,
  RiToolsLine,
  RiUploadCloud2Line,
  RiUser3Line,
  RiWebhookLine
} from '@remixicon/react';
import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAgentTrackingAvailability } from '../scenes/agentTracking/access';
import {
  useSavedTeamViewsSidebarGroups,
  useTeamViewSidebarChildren
} from '../scenes/agentTracking/views/sidebar';
import {
  aiGatewayLogReadScope,
  getAiGatewayFeatures
} from '../scenes/aiGateway/common/access';
import { GatewaySpendWidget } from '../scenes/aiGateway/common/spendWidget';
import { isOwnedSkillsView } from '../scenes/skills/overview/skillViews';
import { useSkillsSidebarGroups } from '../scenes/skills/navigation/sidebarGroups';
import { useSkillMarketplacesNav } from '../scenes/skills/navigation/useSkillMarketplacesNav';

export let ProjectPageLayout = () => {
  let instance = useCurrentInstance();
  let organization = useCurrentOrganization();

  let checkPath = (
    i: { pathname: string; to: string },
    opts?: { exact?: boolean; exclude?: string[] }
  ) => {
    if (opts?.exclude && opts.exclude.some(e => i.pathname.includes(e))) return false;

    return i.pathname === i.to || (!opts?.exact && i.pathname.startsWith(`${i.to}/`));
  };
  useEffect(() => {
    if (!instance.data) return;
    document.title = `${instance.data.project.name} • Metorial Dashboard`;
  }, [instance.data]);

  useEffect(() => {
    if (!instance.data) return;
    lastInstanceIdStore.set(instance.data.id);
  }, [instance.data]);

  let params = [organization.data, instance.data?.project, instance.data] as [
    EntityParam,
    EntityParam,
    EntityParam
  ];
  let dashboardFlags = useDashboardFlags();
  let skillsEnabled = !!dashboardFlags.data?.flags['skills-enabled'];
  let webhooksEnabled = !!dashboardFlags.data?.flags['webhooks-enabled'];
  let chatEnabled = !!dashboardFlags.data?.flags['chat-enabled'];
  let sandboxEnabled = !!dashboardFlags.data?.flags['sandbox-enabled'];
  let networkingEnabled = !!dashboardFlags.data?.flags['networking-enabled'];
  let publicMcpEnabled = !!dashboardFlags.data?.flags['public-mcp-servers-enabled'];

  let aiGateway = getAiGatewayFeatures(dashboardFlags.data?.flags as Record<string, unknown>);
  let scopes = useOrganizationScopes(aiGateway.enabled ? organization.data?.id : null);
  let aiGatewayLogsReadable = !!scopes.data?.scopes.includes(aiGatewayLogReadScope);
  let gatewayPaths = Paths.instance.aiGateway;
  let gatewayItem = (
    icon: React.ReactNode,
    label: string,
    to: string,
    opts?: { exact?: boolean; also?: string[] }
  ) => ({
    icon,
    label,
    to,
    getProps: (i: { pathname: string; to: string }) => ({
      isActive:
        checkPath(i, { exact: opts?.exact }) ||
        (opts?.also ?? []).some(prefix => checkPath({ ...i, to: prefix }))
    })
  });

  let skillsSidebarGroups = useSkillsSidebarGroups({ enabled: skillsEnabled });
  let skillMarketplaces = useSkillMarketplacesNav({ enabled: skillsEnabled });
  let defaultSkillMarketplace = skillMarketplaces[0];
  let location = useLocation();
  let isGatewayRoute = checkPath({
    pathname: location.pathname,
    to: gatewayPaths.overview(...params)
  });
  let agentTracking = useAgentTrackingAvailability();
  let teamViewChildren = useTeamViewSidebarChildren();
  let savedTeamViewsSidebarGroups = useSavedTeamViewsSidebarGroups({
    enabled: checkPath({
      pathname: location.pathname,
      to: Paths.instance.agentTracking.root(...params)
    })
  });

  return (
    <AppLayout
      Nav={() => <OssApplicationLayoutNav />}
      id="product"
      bottom={aiGateway.enabled && isGatewayRoute ? <GatewaySpendWidget /> : undefined}
      mainGroups={[
        {
          items: [
            {
              icon: <RiHome6Line />,
              label: 'Home',
              to: Paths.instance.home(...params),
              getProps: i => ({ isActive: checkPath(i, { exact: true }) })
            },
            {
              icon: <RiPlugLine />,
              label: 'Integrations',
              to: Paths.instance.integrationsOverview(...params),
              getProps: i => ({ isActive: checkPath(i, { exact: true }) })
            },
            {
              icon: <RiLineChartLine />,
              label: 'Usage',
              to: Paths.instance.usage(...params),
              getProps: i => ({ isActive: checkPath(i, { exact: true }) })
            },
            {
              icon: <RiCompassDiscoverLine />,
              label: 'Explorer',
              to: Paths.instance.explorer(...params),
              getProps: i => ({ isActive: checkPath(i, { exact: true }) })
            }
          ]
        },

        {
          label: 'Connect',
          collapsible: true,
          items: [
            {
              icon: <RiPlugLine />,
              label: 'Providers',
              to: Paths.instance.providers(...params),
              getProps: i => ({ isActive: checkPath(i, { exclude: ['configurations'] }) })
            },

            {
              icon: <RiListCheck2 />,
              label: 'Monitoring',
              to: Paths.instance.providerSessions(...params),
              getProps: i => ({ isActive: checkPath(i, { exact: true }) }),

              children: [
                {
                  label: 'Sessions',
                  to: Paths.instance.providerSessions(...params),
                  getProps: i => ({ isActive: checkPath(i, { exact: true }) })
                },
                {
                  label: 'Issues',
                  to: Paths.instance.providerIssues(...params),
                  getProps: i => ({ isActive: checkPath(i, { exact: true }) })
                }
              ]
            },

            {
              icon: <RiWebhookLine />,
              label: 'Magic MCP',
              to: Paths.instance.magicMcp.servers(...params),
              getProps: i => ({ isActive: i.pathname.includes('/magic-mcp/') })
            },

            ...(publicMcpEnabled
              ? [
                  {
                    icon: <RiGlobalLine />,
                    label: 'Public MCP',
                    to: Paths.instance.publicMcp.servers(...params),
                    getProps: (i: { pathname: string }) => ({
                      isActive: i.pathname.includes('/public-mcp/')
                    })
                  }
                ]
              : [])
          ]
        },

        ...(chatEnabled
          ? [
              {
                label: 'Chat',
                collapsible: true,
                items: [
                  {
                    icon: <RiChat3Line />,
                    label: 'Connections',
                    to: Paths.instance.chatConnections(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i, { exact: true })
                    })
                  }
                ]
              }
            ]
          : []),

        ...(webhooksEnabled
          ? [
              {
                label: 'Webhooks',
                collapsible: true,
                items: [
                  {
                    icon: <RiWebhookLine />,
                    label: 'Destinations',
                    to: Paths.instance.eventDestinations(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i, { exact: true })
                    })
                  },
                  {
                    icon: <RiRssLine />,
                    label: 'Events',
                    to: Paths.instance.events(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i, { exact: true })
                    })
                  }
                ]
              }
            ]
          : []),

        ...(skillsEnabled
          ? [
              {
                label: 'Skills',
                collapsible: true,
                items: [
                  {
                    icon: <RiColorFilterAiLine />,
                    label: 'All Skills',
                    to: Paths.instance.skills(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive:
                        (checkPath(i, { exact: true }) && !isOwnedSkillsView()) ||
                        i.pathname.includes('/skill-template/')
                    })
                  },
                  {
                    icon: <RiUser3Line />,
                    label: 'Your Skills',
                    to: Paths.instance.ownedSkills(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive:
                        checkPath(
                          { ...i, to: Paths.instance.skills(...params) },
                          { exact: true }
                        ) && isOwnedSkillsView()
                    })
                  },
                  {
                    icon: <RiFolderLine />,
                    label: 'Groups',
                    to: Paths.instance.skillGroups(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: i.pathname.endsWith('/skills/groups')
                    })
                  },
                  {
                    icon: <RiStore2Line />,
                    label: 'Marketplaces',
                    to: defaultSkillMarketplace
                      ? Paths.instance.skillMarketplace(...params, defaultSkillMarketplace.id)
                      : Paths.instance.skillMarketplaces(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive:
                        i.pathname.includes('/skill-marketplace/') ||
                        i.pathname.endsWith('/skills/marketplaces')
                    }),
                    children:
                      skillMarketplaces.length > 1
                        ? skillMarketplaces.map(marketplace => {
                            let to = Paths.instance.skillMarketplace(
                              ...params,
                              marketplace.id
                            );

                            return {
                              label: marketplace.name,
                              to,
                              getProps: (i: { pathname: string; to: string }) => ({
                                isActive: checkPath(i)
                              })
                            };
                          })
                        : undefined
                  }
                ]
              }
            ]
          : []),

        ...skillsSidebarGroups,

        ...(agentTracking.available
          ? [
              {
                label: 'Agent Usage',
                collapsible: true,
                items: [
                  {
                    icon: <RiTerminalBoxLine />,
                    label: 'Sessions',
                    to: Paths.instance.agentTracking.sessions(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i)
                    })
                  },
                  {
                    icon: <RiMoneyDollarCircleLine />,
                    label: 'Spend',
                    to: Paths.instance.agentTracking.spend(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i, { exact: true })
                    })
                  },
                  {
                    icon: <RiGroupLine />,
                    label: 'Team',
                    to: Paths.instance.agentTracking.team(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i)
                    }),
                    children: teamViewChildren
                  },
                  {
                    icon: <RiToolsLine />,
                    label: 'Tools',
                    to: Paths.instance.agentTracking.tools(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i, { exact: true })
                    })
                  },
                  {
                    icon: <RiFileChartLine />,
                    label: 'Report',
                    to: Paths.instance.agentTracking.report(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i, { exact: true })
                    })
                  },
                  {
                    icon: <RiRadarLine />,
                    label: 'Coverage',
                    to: Paths.instance.agentTracking.coverage(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i, { exact: true })
                    })
                  },
                  {
                    icon: <RiPlug2Line />,
                    label: 'Setup',
                    to: Paths.instance.agentTracking.setup(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i, { exact: true })
                    })
                  }
                ]
              }
            ]
          : []),

        ...savedTeamViewsSidebarGroups,

        ...(sandboxEnabled
          ? [
              {
                label: 'Sandboxes',
                collapsible: true,
                items: [
                  {
                    icon: <RiInstanceLine />,
                    label: 'Machines',
                    to: Paths.instance.sandboxMachines(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i)
                    })
                  },
                  {
                    icon: <RiStackLine />,
                    label: 'Machine Images',
                    to: Paths.instance.sandboxImages(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i)
                    })
                  },
                  {
                    icon: <RiHardDrive3Line />,
                    label: 'Disks',
                    to: Paths.instance.sandboxDisks(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i)
                    })
                  }
                ]
              }
            ]
          : []),

        ...(networkingEnabled
          ? [
              {
                label: 'Networking',
                collapsible: true,
                items: [
                  {
                    icon: <RiShieldKeyholeLine />,
                    label: 'Firewalls',
                    to: Paths.instance.networkFirewalls(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive:
                        checkPath(i) ||
                        checkPath({ ...i, to: Paths.instance.network(...params, 'firewall') })
                    })
                  },
                  {
                    icon: <RiFlowChart />,
                    label: 'Internet Gateway',
                    to: Paths.instance.networkSettings(...params),
                    getProps: (i: { pathname: string; to: string }) => ({
                      isActive: checkPath(i, { exact: true })
                    })
                  }
                ]
              }
            ]
          : []),

        ...(aiGateway.enabled
          ? [
              {
                label: 'AI Gateway',
                collapsible: true,
                items: [
                  gatewayItem(<RiRouteLine />, 'Overview', gatewayPaths.overview(...params), {
                    exact: true
                  }),
                  gatewayItem(<RiLineChartLine />, 'Usage', gatewayPaths.usage(...params)),
                  ...(aiGatewayLogsReadable
                    ? [
                        gatewayItem(
                          <RiFileList3Line />,
                          'Requests',
                          gatewayPaths.requests(...params),
                          { also: [gatewayPaths.overview(...params, 'request')] }
                        )
                      ]
                    : []),
                  gatewayItem(
                    <RiMessage3Line />,
                    'Playground',
                    gatewayPaths.playground(...params)
                  ),
                  gatewayItem(
                    <RiStackLine />,
                    'Model Catalog',
                    gatewayPaths.models(...params),
                    {
                      also: [gatewayPaths.overview(...params, 'model')]
                    }
                  ),
                  gatewayItem(
                    <RiGitMergeLine />,
                    'Virtual Models',
                    gatewayPaths.virtualModels(...params),
                    { also: [gatewayPaths.overview(...params, 'virtual-model')] }
                  ),
                  gatewayItem(
                    <RiPlugLine />,
                    'Provider Connections',
                    gatewayPaths.connections(...params),
                    { also: [gatewayPaths.overview(...params, 'connection')] }
                  ),
                  gatewayItem(
                    <RiKey2Line />,
                    'Gateway Tokens',
                    gatewayPaths.tokens(...params)
                  ),
                  gatewayItem(<RiSpeedUpLine />, 'Limits', gatewayPaths.limits(...params)),
                  gatewayItem(
                    <RiFilter3Line />,
                    'Model Access',
                    gatewayPaths.modelAccess(...params)
                  ),
                  ...(aiGateway.guardrails
                    ? [
                        gatewayItem(
                          <RiShieldCheckLine />,
                          'Guardrails',
                          gatewayPaths.guardrails(...params)
                        )
                      ]
                    : []),
                  ...(aiGateway.caching
                    ? [
                        gatewayItem(
                          <RiDatabase2Line />,
                          'Caching',
                          gatewayPaths.caching(...params)
                        )
                      ]
                    : []),
                  ...(aiGateway.exportsOrDrains
                    ? [
                        gatewayItem(
                          <RiUploadCloud2Line />,
                          'Exports & Drains',
                          gatewayPaths.exports(...params)
                        )
                      ]
                    : []),
                  gatewayItem(
                    <RiSettings3Line />,
                    'Settings',
                    gatewayPaths.settings(...params)
                  )
                ]
              }
            ]
          : []),

        {
          label: 'Providers',
          collapsible: true,
          items: [
            {
              icon: <RiUploadCloud2Line />,
              label: 'External Providers',
              to: Paths.instance.externalProviders(...params),
              getProps: i => ({ isActive: checkPath(i, { exact: true }) })
            },
            {
              icon: <RiChatVoiceAiLine />,
              label: 'Custom Providers',
              to: Paths.instance.customProviders(...params),
              getProps: i => ({ isActive: checkPath(i, { exact: true }) })
            }
          ]
        },

        {
          label: 'Settings',
          collapsible: true,
          items: [
            {
              icon: <RiBriefcase4Line />,
              label: 'Organization',
              to: Paths.organization.settings(organization.data),
              getProps: i => ({ isActive: checkPath(i, { exact: true }) })
            },

            {
              icon: <RiGroupLine />,
              label: 'Team',
              to: Paths.organization.members(organization.data),
              getProps: i => ({ isActive: checkPath(i, { exact: true }) })
            }
          ]
        }
      ]}
    >
      <Outlet />
    </AppLayout>
  );
};
