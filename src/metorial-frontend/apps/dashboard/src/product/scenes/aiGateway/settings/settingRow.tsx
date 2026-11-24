import { Text, theme } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';

let Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 14px 0;

  &:first-child {
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
  }

  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }

  @media (max-width: 640px) {
    flex-direction: column;
    align-items: stretch;
  }
`;

let Copy = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  max-width: 620px;
`;

let Control = styled.div`
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
`;

export let SettingRows = styled.div`
  display: flex;
  flex-direction: column;
`;

export let SettingRow = ({
  title,
  description,
  children
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <Row>
    <Copy>
      <Text size="2" weight="strong">
        {title}
      </Text>
      {description ? (
        <Text size="2" color="gray600">
          {description}
        </Text>
      ) : null}
    </Copy>

    <Control>{children}</Control>
  </Row>
);

export let ControlWidth = styled.div<{ $width?: number }>`
  width: ${p => p.$width ?? 160}px;
`;
