import { Menu, theme, Tooltip, type MenuProps } from '@metorial/ui';
import { RiCheckLine, RiEditBoxLine, RiHistoryLine, RiMore2Line } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { AgentOrb, type AgentOrbState, type AgentOrbVariant } from './agentOrb';
import { IconButton } from './primitives';
import { useAgentPreferences } from './preferences';

let HeaderRoot = styled.header`
  height: 52px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px 0 16px;
  border-bottom: 1px solid ${theme.colors.gray300};
  gap: 12px;
`;

let HeaderLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`;

let HeaderTitle = styled.span`
  font-weight: 600;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

let AgentPill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 22px;
  padding: 0 8px;
  border-radius: 99px;
  background: ${theme.colors.gray250};
  font-size: 12px;
  color: ${theme.colors.gray700};
  white-space: nowrap;
`;

let HeaderRight = styled.div`
  display: flex;
  gap: 2px;
`;

let check = (active: boolean) => (active ? <RiCheckLine size={14} /> : <span />);

let orbVariants: { id: AgentOrbVariant; label: string }[] = [
  { id: 'nebula', label: 'Nebula' },
  { id: 'constellation', label: 'Constellation' }
];

export let useAgentPreferenceMenuItems = (): MenuProps['items'] => {
  let preferences = useAgentPreferences();

  return [
    {
      type: 'submenu',
      label: 'Agent Orb',
      items: orbVariants.map(variant => ({
        id: `orb_${variant.id}`,
        label: variant.label,
        icon: check(preferences.orbVariant == variant.id),
        onClick: () => preferences.setOrbVariant(variant.id)
      }))
    },
    {
      id: 'verbosity',
      label: 'Show All Steps',
      icon: check(preferences.verbosity == 'all'),
      onClick: () =>
        preferences.setVerbosity(preferences.verbosity == 'all' ? 'summary' : 'all')
    }
  ] as MenuProps['items'];
};

export let AgentPreferencesMenu = (p: {
  children: React.ReactNode;
  extraItems?: MenuProps['items'];
}) => {
  let items = useAgentPreferenceMenuItems();

  return (
    <Menu
      items={[
        ...(p.extraItems?.length ? [...p.extraItems, { type: 'separator' as const }] : []),
        ...items
      ]}
    >
      {p.children}
    </Menu>
  );
};

export let ConversationHeader = (p: {
  title: string;
  agentName: string;
  agentSlug: string;
  orbVariant: AgentOrbVariant;
  orbState: AgentOrbState;
  onOpenHistory?: () => void;
  onNewConversation?: () => void;
  crumb?: React.ReactNode;
  actions?: React.ReactNode;
  menuItems?: MenuProps['items'];
}) => (
  <HeaderRoot>
    <HeaderLeft>
      <AgentOrb
        size={22}
        state={p.orbState}
        variant={p.orbVariant}
        assistantSlug={p.agentSlug}
      />
      {p.crumb}
      <HeaderTitle>{p.title}</HeaderTitle>
      <AgentPill>{p.agentName}</AgentPill>
    </HeaderLeft>
    <HeaderRight>
      {p.actions}
      {p.onOpenHistory && (
        <Tooltip content="History">
          <IconButton aria-label="History" onClick={p.onOpenHistory}>
            <RiHistoryLine />
          </IconButton>
        </Tooltip>
      )}
      {p.onNewConversation && (
        <Tooltip content="New Conversation">
          <IconButton aria-label="New Conversation" onClick={p.onNewConversation}>
            <RiEditBoxLine />
          </IconButton>
        </Tooltip>
      )}
      <AgentPreferencesMenu extraItems={p.menuItems}>
        <IconButton aria-label="More">
          <RiMore2Line />
        </IconButton>
      </AgentPreferencesMenu>
    </HeaderRight>
  </HeaderRoot>
);
