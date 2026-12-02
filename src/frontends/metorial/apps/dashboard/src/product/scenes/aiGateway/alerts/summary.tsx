import { Badge, type ColorType, Text, theme, Tooltip } from '@metorial/ui';
import { RiMailLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { LimitUsageBar } from '../common/limitUsageBar';
import {
  alertStatusLabels,
  formatAlertLimit,
  formatAlertTarget,
  formatLastTrigger,
  type GatewayLimitAlert,
  type LimitAlertStatus,
  summarizeRecipients
} from './lib';

let Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

let Recipients = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;

  svg {
    flex-shrink: 0;
    width: 14px;
    height: 14px;
    color: ${theme.colors.gray600};
  }
`;

let LimitLine = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
`;

let Row = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(140px, 200px);
  gap: 12px;
  align-items: center;
  padding: 10px 0;
`;

let Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
`;

let statusColors: Record<LimitAlertStatus, ColorType> = {
  active: 'green',
  disabled: 'gray',
  no_recipients: 'orange'
};

export let AlertStatusBadge = ({ status }: { status: LimitAlertStatus }) => (
  <Badge color={statusColors[status]} size="1">
    {alertStatusLabels[status]}
  </Badge>
);

export let AlertLimit = ({ alert }: { alert: GatewayLimitAlert }) => (
  <LimitLine>
    <Text size="1" color="gray600">
      {formatAlertLimit(alert.limit)}
    </Text>
    {alert.limit.mode == 'monitor' && (
      <Badge color="gray" size="1">
        Monitor
      </Badge>
    )}
  </LimitLine>
);

export let AlertTarget = ({ alert }: { alert: GatewayLimitAlert }) => (
  <div>
    <Text size="2" weight="strong">
      {formatAlertTarget(alert)}
    </Text>
    <AlertLimit alert={alert} />
  </div>
);

export let ThresholdChips = ({ thresholds }: { thresholds: number[] }) => (
  <Chips>
    {thresholds.map(threshold => (
      <Badge key={threshold} color="gray" size="1">
        {threshold}%
      </Badge>
    ))}
  </Chips>
);

export let AlertRecipients = ({ alert }: { alert: GatewayLimitAlert }) => {
  let { labels, more } = summarizeRecipients(alert);
  let all = summarizeRecipients(alert, Infinity).labels;

  if (alert.recipientCount == 0) {
    return (
      <Text size="2" color="gray600">
        None
      </Text>
    );
  }

  let content = (
    <Recipients>
      <RiMailLine />
      <Text as="span" size="2">
        {labels.join(', ')}
        {more > 0 && ` +${more}`}
      </Text>
    </Recipients>
  );

  return more > 0 ? (
    <Tooltip content={all.join(', ')}>
      <span>{content}</span>
    </Tooltip>
  ) : (
    content
  );
};

export let AlertLastSent = ({ alert }: { alert: GatewayLimitAlert }) => (
  <Text size="2" color={alert.lastTrigger ? undefined : 'gray600'}>
    {formatLastTrigger(alert.lastTrigger)}
  </Text>
);

export let AlertRowSummary = ({ alert }: { alert: GatewayLimitAlert }) => (
  <Row>
    <div>
      <AlertLimit alert={alert} />
      <Meta>
        <ThresholdChips thresholds={alert.thresholds} />
        <AlertRecipients alert={alert} />
        {alert.status != 'active' && <AlertStatusBadge status={alert.status} />}
      </Meta>
    </div>
    <LimitUsageBar limit={alert.limit} />
  </Row>
);
