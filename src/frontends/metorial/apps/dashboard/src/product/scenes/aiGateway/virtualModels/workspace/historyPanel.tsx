import { useAiGatewayVirtualModelVersions } from '@metorial/state';
import { Badge, NavButton, Spinner, Switch, Text, theme } from '@metorial/ui';
import { RiArrowDownSLine, RiArrowUpSLine, RiHistoryLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../../lib/formatDate';
import { routingSummary, type VirtualModelVersion } from '../definition';
import { CanvasPanel } from './canvasPanel';

let List = styled.ol`
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 8px;
  list-style: none;
`;

let Row = styled.button<{ $selected: boolean }>`
  display: flex;
  gap: 10px;
  width: 100%;
  padding: 9px 10px;
  border: none;
  border-radius: 8px;
  background: ${p => (p.$selected ? theme.colors.gray200 : 'transparent')};
  box-shadow: ${p => (p.$selected ? `inset 0 0 0 1px ${theme.colors.gray400}` : 'none')};
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${theme.colors.gray200};
  }
`;

let Dot = styled.span<{ $tone: 'live' | 'draft' | 'default' }>`
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: 1px solid
    ${p =>
      p.$tone == 'live'
        ? theme.colors.green600
        : p.$tone == 'draft'
          ? theme.colors.orange600
          : theme.colors.gray400};
  border-radius: 50%;
  background: ${p =>
    p.$tone == 'live'
      ? theme.colors.green200
      : p.$tone == 'draft'
        ? theme.colors.orange200
        : theme.colors.background};
  color: ${p =>
    p.$tone == 'live'
      ? theme.colors.green900
      : p.$tone == 'draft'
        ? theme.colors.orange900
        : theme.colors.gray700};
  font-size: 11.5px;
  font-weight: 600;
`;

let RowBody = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

let RowHead = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
`;

let Pager = styled.div`
  display: flex;
  justify-content: center;
  gap: 4px;
  padding: 0 8px 12px;
`;

let Empty = styled.div`
  display: flex;
  justify-content: center;
  padding: 32px 16px;
`;

let describeVersion = (version: VirtualModelVersion) => {
  let summary = routingSummary(version.definition);
  return [
    `${summary.rules} ${summary.rules == 1 ? 'rule' : 'rules'}`,
    `${summary.models.length} ${summary.models.length == 1 ? 'model' : 'models'}`,
    summary.decision ? 'decision model' : null
  ]
    .filter(Boolean)
    .join(' · ');
};

export let VirtualModelHistoryPanel = (p: {
  versions: ReturnType<typeof useAiGatewayVirtualModelVersions>;
  liveId: string | null;
  selectedId: string | null;
  hasDraft: boolean;
  draftBaseNumber: number | null;
  highlight: boolean;
  onHighlightChange: (highlight: boolean) => void;
  onSelect: (versionId: string | null) => void;
  onClose: () => void;
}) => {
  let items = p.versions.data?.items ?? [];
  let pagination = p.versions.data?.pagination;

  return (
    <CanvasPanel
      label="Version history"
      icon={<RiHistoryLine />}
      title="Version History"
      flush
      onClose={p.onClose}
      footer={
        <Switch
          label="Highlight Changes"
          checked={p.highlight}
          onCheckedChange={p.onHighlightChange}
        />
      }
    >
      <List>
        {p.hasDraft && !pagination?.hasMoreBefore && (
          <li>
            <Row $selected={!p.selectedId} type="button" onClick={() => p.onSelect(null)}>
              <Dot $tone="draft">•</Dot>
              <RowBody>
                <RowHead>
                  <Text size="2" weight="strong">
                    Current Draft
                  </Text>
                </RowHead>
                <Text size="1" color="gray700">
                  Unsaved
                  {p.draftBaseNumber ? ` changes to v${p.draftBaseNumber}` : ' changes'}
                </Text>
              </RowBody>
            </Row>
          </li>
        )}

        {items.map(version => {
          let isLive = version.id == p.liveId;

          return (
            <li key={version.id}>
              <Row
                $selected={version.id == p.selectedId}
                type="button"
                onClick={() => p.onSelect(version.id)}
              >
                <Dot $tone={isLive ? 'live' : 'default'}>{version.number}</Dot>
                <RowBody>
                  <RowHead>
                    <Text size="2" weight="strong">
                      v{version.number}
                    </Text>
                    {isLive && (
                      <Badge color="green" size="1">
                        Live
                      </Badge>
                    )}
                  </RowHead>
                  <Text size="1" color="gray700">
                    {describeVersion(version)}
                  </Text>
                  <Text size="1" color="gray600">
                    {formatRelativeTime(version.createdAt)}
                  </Text>
                </RowBody>
              </Row>
            </li>
          );
        })}
      </List>

      {!p.versions.data && (
        <Empty>
          <Spinner />
        </Empty>
      )}

      {(pagination?.hasMoreBefore || pagination?.hasMoreAfter) && (
        <Pager>
          {pagination.hasMoreBefore && (
            <NavButton icon={<RiArrowUpSLine />} onClick={p.versions.previous}>
              Newer
            </NavButton>
          )}
          {pagination.hasMoreAfter && (
            <NavButton icon={<RiArrowDownSLine />} onClick={p.versions.next}>
              Older
            </NavButton>
          )}
        </Pager>
      )}
    </CanvasPanel>
  );
};
