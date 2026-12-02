import { Button, Text, theme } from '@metorial/ui';
import { RiBuildingLine, RiKey2Line, RiPencilLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { formatLimit, type GatewayLimit } from '../common/format';
import { LimitUsageBar } from '../common/limitUsageBar';
import { describeLimitOwner } from './lib';

let Row = styled.div<{ $withOwner: boolean }>`
  display: grid;
  grid-template-columns: ${p =>
    p.$withOwner
      ? 'minmax(0, 1.2fr) minmax(0, 0.9fr) minmax(160px, 1fr) 30px'
      : 'minmax(0, 1fr) minmax(160px, 1fr) 30px'};
  align-items: center;
  gap: 16px;
  padding: 12px 14px 12px 16px;

  & + & {
    border-top: 1px solid ${theme.colors.gray300};
  }

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr) 30px;
  }
`;

let Owner = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`;

let OwnerIcon = styled.span`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: ${theme.colors.gray250};
  color: ${theme.colors.gray700};

  svg {
    width: 15px;
    height: 15px;
  }
`;

let OwnerName = styled.div`
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

let Empty = styled.div`
  padding: 18px 16px;
`;

let Footer = styled.div`
  padding: 10px 16px;
  border-top: 1px solid ${theme.colors.gray300};
  background: ${theme.colors.gray100};
`;

let LimitOwner = ({ limit }: { limit: GatewayLimit }) => (
  <Owner>
    <OwnerIcon>{limit.scope == 'consumer' ? <RiBuildingLine /> : <RiKey2Line />}</OwnerIcon>
    <OwnerName>
      <Text as="span" size="2" weight="medium">
        {describeLimitOwner(limit)}
      </Text>
      <Text size="1" color="gray600">
        {limit.scope == 'consumer' ? 'Consumer' : 'Token'}
      </Text>
    </OwnerName>
  </Owner>
);

export let LimitRow = ({
  limit,
  withOwner,
  emphasize,
  onEdit
}: {
  limit: GatewayLimit;
  withOwner?: boolean;
  emphasize?: boolean;
  onEdit?: () => void;
}) => (
  <Row $withOwner={!!withOwner}>
    {withOwner && <LimitOwner limit={limit} />}

    <Text size="2" weight={emphasize ? 'strong' : 'regular'}>
      {formatLimit(limit)}
    </Text>

    <LimitUsageBar limit={limit} showPercent />

    {onEdit ? (
      <Button
        size="1"
        variant="ghost"
        icon={<RiPencilLine />}
        aria-label="Edit Limit"
        title="Edit Limit"
        onClick={onEdit}
      />
    ) : (
      <span />
    )}
  </Row>
);

export let LimitListEmpty = ({ children }: { children: React.ReactNode }) => (
  <Empty>
    <Text size="2" color="gray600">
      {children}
    </Text>
  </Empty>
);

export let LimitListFooter = ({ children }: { children: React.ReactNode }) => (
  <Footer>{children}</Footer>
);
