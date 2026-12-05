import {
  Button,
  FloatingBar,
  FloatingBarSeparator,
  FloatingMenu,
  type FloatingMenuItem,
  FloatingPopover,
  NavButton,
  NavIconButton,
  NavNameInput,
  theme
} from '@metorial/ui';
import {
  RiArrowLeftLine,
  RiBarChartBoxLine,
  RiErrorWarningLine,
  RiEyeLine,
  RiFlaskLine,
  RiHistoryLine,
  RiMoreFill,
  RiReplay15Line,
  RiSettings3Line
} from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';
import type { DefinitionIssue } from '../definition';
import { Mono } from '../editor/styles';

export type WorkspaceRoute = 'test' | 'replay';

export type WorkspacePanel = 'history' | 'settings';

export type WorkspaceStatus =
  | { kind: 'live'; number: number | null }
  | { kind: 'draft'; baseNumber: number | null }
  | { kind: 'history' };

let Cluster = styled.div<{ $side: 'left' | 'right' }>`
  position: absolute;
  top: 14px;
  ${p => p.$side}: 14px;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: calc(50% - 21px);

  > * {
    flex: 0 0 auto;
  }
`;

let Chip = styled.span<{ $tone: 'green' | 'orange' | 'gray' }>`
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 5px;
  height: 24px;
  margin: 0 4px;
  padding: 0 8px;
  border-radius: 999px;
  background: ${p =>
    p.$tone == 'green'
      ? theme.colors.green100
      : p.$tone == 'orange'
        ? theme.colors.orange100
        : theme.colors.gray250};
  color: ${p =>
    p.$tone == 'green'
      ? theme.colors.green900
      : p.$tone == 'orange'
        ? theme.colors.orange900
        : theme.colors.gray700};
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;

  svg {
    width: 13px;
    height: 13px;
  }
`;

let ChipDot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
`;

let ProblemsTrigger = styled.button`
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  border: none;
  border-radius: 7px;
  background: ${theme.colors.red100};
  color: ${theme.colors.red900};
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: ${theme.colors.red200};
  }

  svg {
    width: 14px;
    height: 14px;
  }
`;

let IssueList = styled.div`
  display: flex;
  flex-direction: column;
  max-height: 320px;
  padding: 0 6px 6px;
  overflow-y: auto;
`;

let IssueRow = styled.button`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px;
  border: none;
  border-radius: 7px;
  background: none;
  color: ${theme.colors.gray800};
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${theme.colors.gray200};
    color: ${theme.colors.foreground};
  }
`;

let StatusChip = ({ status }: { status: WorkspaceStatus }) => {
  if (status.kind == 'history') {
    return (
      <Chip $tone="gray">
        <RiEyeLine />
        Read Only
      </Chip>
    );
  }

  if (status.kind == 'draft') {
    return (
      <Chip $tone="orange" title="Unsaved changes stay in this browser until you save">
        <ChipDot />
        Draft{status.baseNumber ? ` of v${status.baseNumber}` : ''}
      </Chip>
    );
  }

  return (
    <Chip $tone="green">
      <ChipDot />
      {status.number ? `v${status.number} Live` : 'Live'}
    </Chip>
  );
};

let Problems = ({
  issues,
  onSelect
}: {
  issues: DefinitionIssue[];
  onSelect: (issue: DefinitionIssue) => void;
}) => {
  let [open, setOpen] = useState(false);

  return (
    <FloatingPopover
      open={open}
      onOpenChange={setOpen}
      width={340}
      title="Problems"
      description="Fix these before saving. Click one to jump to the step."
      trigger={
        <ProblemsTrigger type="button">
          <RiErrorWarningLine />
          {issues.length} {issues.length == 1 ? 'Problem' : 'Problems'}
        </ProblemsTrigger>
      }
    >
      <IssueList>
        {issues.map((issue, index) => (
          <IssueRow
            key={index}
            type="button"
            onClick={() => {
              setOpen(false);
              onSelect(issue);
            }}
          >
            <Mono>{issue.path}</Mono>
            <span>{issue.message}</span>
          </IssueRow>
        ))}
      </IssueList>
    </FloatingPopover>
  );
};

export let WorkspaceNavLeft = (p: {
  name: string;
  canWrite: boolean;
  status: WorkspaceStatus;
  issues: DefinitionIssue[];
  onBack: () => void;
  onNameChange: (name: string) => Promise<void>;
  onSelectIssue: (issue: DefinitionIssue) => void;
}) => (
  <Cluster $side="left">
    <FloatingBar>
      <NavIconButton
        icon={<RiArrowLeftLine />}
        label="Back to virtual models"
        onClick={p.onBack}
      />
      <FloatingBarSeparator />
      <NavNameInput
        name={p.name}
        label="Virtual model name"
        readOnly={!p.canWrite}
        onNameChange={p.onNameChange}
      />
      <StatusChip status={p.status} />
    </FloatingBar>

    {p.status.kind != 'history' && p.issues.length > 0 && (
      <FloatingBar>
        <Problems issues={p.issues} onSelect={p.onSelectIssue} />
      </FloatingBar>
    )}
  </Cluster>
);

export let WorkspaceNavRight = (p: {
  route: WorkspaceRoute | null;
  panel: WorkspacePanel | null;
  isDirty: boolean;
  moreItems: FloatingMenuItem[];
  save: { disabled: boolean; loading: boolean; success: boolean; onClick: () => void } | null;
  onRoute: (route: WorkspaceRoute) => void;
  onInsights: () => void;
  onPanel: (panel: WorkspacePanel) => void;
}) => (
  <Cluster $side="right">
    <FloatingBar>
      <NavButton icon={<RiBarChartBoxLine />} onClick={p.onInsights}>
        Insights
      </NavButton>
      <NavButton
        icon={<RiFlaskLine />}
        active={p.route == 'test'}
        onClick={() => p.onRoute('test')}
      >
        {p.isDirty ? 'Test Draft' : 'Test'}
      </NavButton>
      <NavButton
        icon={<RiReplay15Line />}
        active={p.route == 'replay'}
        onClick={() => p.onRoute('replay')}
      >
        Replay
      </NavButton>
      <FloatingBarSeparator />
      <NavIconButton
        icon={<RiHistoryLine />}
        label="Version history"
        active={p.panel == 'history'}
        onClick={() => p.onPanel('history')}
      />
      <NavIconButton
        icon={<RiSettings3Line />}
        label="Settings"
        active={p.panel == 'settings'}
        onClick={() => p.onPanel('settings')}
      />
      <FloatingMenu
        trigger={<NavIconButton icon={<RiMoreFill />} label="More" />}
        items={p.moreItems}
        align="end"
        minWidth={220}
      />
      {p.save && (
        <>
          <FloatingBarSeparator />
          <Button
            size="2"
            aria-label="Save"
            disabled={p.save.disabled}
            loading={p.save.loading}
            success={p.save.success}
            onClick={p.save.onClick}
          >
            Save
          </Button>
        </>
      )}
    </FloatingBar>
  </Cluster>
);
