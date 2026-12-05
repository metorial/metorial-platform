import { SubjectAvatar, type AccessSubjectKind } from '@metorial/access-ui';
import { Combobox, type ComboboxItemData, Select, Text, theme } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';

type ComboboxProvider<Option> = React.ComponentProps<typeof Combobox<Option>>['provider'];

export type AccessListLevel = { id: string; label: string };

export type AccessListRow = {
  id: string;
  name: string;
  description?: React.ReactNode;
  pill?: string;
  avatar: React.ReactNode;
  level: string;
  busy?: boolean;
};

let AddRow = styled.div`
  padding: 12px 16px;
`;

let RowList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0 16px 8px 16px;
  max-height: 320px;
  overflow: auto;
`;

let Row = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
`;

export let AccessRowInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
`;

export let AccessRowName = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  color: ${theme.colors.foreground};
`;

export let AccessTruncate = styled.span`
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

export let AccessMuted = styled.span`
  font-size: 12px;
  color: ${theme.colors.gray700};
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

let Pill = styled.span`
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  background: ${theme.colors.gray200};
  color: ${theme.colors.gray800};
  font-size: 11px;
  font-weight: 600;
`;

export let AccessSelectWrap = styled.div`
  width: 132px;
  flex: 0 0 auto;
`;

export let AccessIconAvatar = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 9px;
  background: ${theme.colors.gray200};
  color: ${theme.colors.gray800};
  flex: 0 0 auto;

  svg {
    width: 18px;
    height: 18px;
  }
`;

let EmptyState = styled.div`
  padding: 8px 0 12px 0;
`;

export let accessSubjectAvatar = (p: {
  kind: AccessSubjectKind;
  id: string;
  name: string;
  imageUrl?: string | null;
}) => <SubjectAvatar kind={p.kind} id={p.id} name={p.name} imageUrl={p.imageUrl} size={36} />;

export let AccessList = <Option,>(p: {
  addLabel: string;
  addDisabled?: boolean;
  canWrite?: boolean;
  provider: ComboboxProvider<Option>;
  renderItem: (item: ComboboxItemData<Option>) => React.ReactNode;
  onAdd: (option: Option) => void;
  rows: AccessListRow[];
  levels: AccessListLevel[];
  onLevelChange: (row: AccessListRow, level: string) => void;
  emptyText: string;
}) => {
  let canWrite = p.canWrite ?? true;

  return (
    <>
      {canWrite && (
        <AddRow>
          <Combobox<Option>
            label={p.addLabel}
            hideLabel
            size="2"
            placeholder={`${p.addLabel}…`}
            disabled={p.addDisabled}
            value={null}
            provider={p.provider}
            renderItem={p.renderItem}
            hideItemIndicator
            onChange={(_, item) => {
              if (item?.data) p.onAdd(item.data);
            }}
          />
        </AddRow>
      )}

      <RowList style={canWrite ? undefined : { paddingTop: 8 }}>
        {p.rows.map(row => (
          <Row key={row.id}>
            {row.avatar}
            <AccessRowInfo>
              <AccessRowName>
                <AccessTruncate>{row.name}</AccessTruncate>
                {row.pill && <Pill>{row.pill}</Pill>}
              </AccessRowName>
              {row.description && <AccessMuted>{row.description}</AccessMuted>}
            </AccessRowInfo>
            <AccessSelectWrap>
              <Select
                label="Access"
                hideLabel
                size="2"
                value={row.level}
                disabled={!canWrite || row.busy}
                items={p.levels}
                onChange={value => p.onLevelChange(row, value)}
              />
            </AccessSelectWrap>
          </Row>
        ))}

        {p.rows.length == 0 && (
          <EmptyState>
            <Text size="2" color="gray600">
              {p.emptyText}
            </Text>
          </EmptyState>
        )}
      </RowList>
    </>
  );
};
