import { CodeEditor } from '@metorial/code-editor';
import { renderWithPagination } from '@metorial/data-hooks';
import { useAiGatewayVirtualModel, useAiGatewayVirtualModelVersions } from '@metorial/state';
import { Badge, Button, confirm, Select, Text, theme, toast } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import React, { useState } from 'react';
import styled from 'styled-components';
import { formatRelativeTime } from '../../../lib/formatDate';
import { useGatewayAccess } from '../common/access';
import {
  normalizeDefinition,
  routingSummary,
  toDefinitionJson,
  type VirtualModel,
  type VirtualModelVersion
} from './definition';
import { useVirtualModelDraft } from './draft';
import { DefinitionDiff } from './saveDialog';

let Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
  gap: 16px;
  align-items: start;

  @media (max-width: 1000px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

let Timeline = styled.ol`
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
`;

let Item = styled.li<{ $selected: boolean }>`
  display: flex;
  gap: 12px;
  margin: 0 -10px;
  padding: 10px;
  border-radius: 8px;
  background: ${p => (p.$selected ? theme.colors.gray200 : 'transparent')};
  cursor: pointer;

  &:hover {
    background: ${theme.colors.gray200};
  }
`;

let Dot = styled.span<{ $live: boolean }>`
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 1px solid ${p => (p.$live ? theme.colors.green600 : theme.colors.gray400)};
  border-radius: 50%;
  background: ${p => (p.$live ? theme.colors.green200 : theme.colors.background)};
  color: ${p => (p.$live ? theme.colors.green900 : theme.colors.gray700)};
  font-size: 12px;
  font-weight: 600;
`;

let ItemBody = styled.div`
  flex: 1;
  min-width: 0;
`;

let ItemHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 26px;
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

export let VirtualModelVersions = ({ virtualModel }: { virtualModel: VirtualModel }) => {
  let access = useGatewayAccess();
  let instanceId = access.instanceId;
  let canWrite = access.canWrite === true;
  let versions = useAiGatewayVirtualModelVersions(instanceId, virtualModel.id, {
    order: 'desc'
  });
  let loader = useAiGatewayVirtualModel(instanceId, virtualModel.id);
  let rollback = loader.useRollbackMutator();
  let draft = useVirtualModelDraft(instanceId, virtualModel);

  let liveId = virtualModel.currentVersion?.id ?? null;
  let [selectedId, setSelectedId] = useState<string | null>(null);
  let [compareId, setCompareId] = useState<string | null>(null);

  let rollBack = (version: VirtualModelVersion) => {
    let nextNumber = (virtualModel.currentVersion?.number ?? 0) + 1;

    confirm({
      title: `Roll Back to v${version.number}?`,
      description: `This creates v${nextNumber} with the definition of v${version.number} and makes it live immediately.${
        draft.isDirty
          ? ' Your unsaved draft is kept, but it will be based on an older version.'
          : ''
      }`,
      confirmText: 'Roll Back',
      onConfirm: async () => {
        let [result] = await rollback.mutate({ versionId: version.id });
        if (!result) return;

        setSelectedId(null);
        setCompareId(null);
        toast.success(
          `Rolled back to v${version.number} as v${result.currentVersion?.number ?? nextNumber}`
        );
      }
    });
  };

  return renderWithPagination(versions, {
    emptyState: (
      <Text size="2" color="gray600" align="center">
        This virtual model has no versions yet.
      </Text>
    )
  })(({ data }) => {
    let items = data.items;
    let selected = items.find(item => item.id == (selectedId ?? liveId)) ?? items[0];
    let previous = selected
      ? items.find(item => item.number == selected.number - 1)
      : undefined;
    let compare =
      compareId == 'none'
        ? null
        : ((compareId ? items.find(item => item.id == compareId) : undefined) ??
          previous ??
          null);

    return (
      <Layout>
        <Box
          title={selected ? `v${selected.number}` : 'Definition'}
          description={
            compare
              ? `Changes compared to v${compare.number}`
              : previous
                ? 'Full definition'
                : 'The first version of this virtual model'
          }
          rightActions={
            selected && items.length > 1 ? (
              <div style={{ width: 170 }}>
                <Select
                  label="Compare With"
                  hideLabel
                  size="2"
                  value={compare?.id ?? 'none'}
                  items={[
                    { id: 'none', label: 'No comparison' },
                    ...items
                      .filter(item => item.id != selected.id)
                      .map(item => ({ id: item.id, label: `Compare with v${item.number}` }))
                  ]}
                  onChange={setCompareId}
                />
              </div>
            ) : undefined
          }
        >
          {selected &&
            (compare ? (
              <DefinitionDiff
                original={normalizeDefinition(compare.definition)}
                value={normalizeDefinition(selected.definition)}
                height="560px"
              />
            ) : (
              <CodeEditor
                height="560px"
                lang="json"
                readOnly
                value={toDefinitionJson(normalizeDefinition(selected.definition))}
              />
            ))}
        </Box>

        <Box
          title="Versions"
          description="Each save creates a new version. Click one to view it."
        >
          <Timeline>
            {items.map(version => {
              let isLive = version.id == liveId;

              return (
                <Item
                  key={version.id}
                  $selected={version.id == selected?.id}
                  onClick={() => {
                    setSelectedId(version.id);
                    setCompareId(null);
                  }}
                >
                  <Dot $live={isLive}>{version.number}</Dot>
                  <ItemBody>
                    <ItemHead>
                      <Text size="2" weight="strong">
                        v{version.number}{' '}
                        {isLive && (
                          <Badge color="green" size="1">
                            Live
                          </Badge>
                        )}
                      </Text>
                      {!isLive && canWrite && (
                        <Button
                          size="1"
                          variant="outline"
                          onClick={event => {
                            event.stopPropagation();
                            rollBack(version);
                          }}
                        >
                          Roll Back
                        </Button>
                      )}
                    </ItemHead>
                    <Text size="1" color="gray700">
                      {describeVersion(version)}
                    </Text>
                    <Text size="1" color="gray600">
                      {formatRelativeTime(version.createdAt)}
                    </Text>
                  </ItemBody>
                </Item>
              );
            })}
          </Timeline>
        </Box>
      </Layout>
    );
  });
};
