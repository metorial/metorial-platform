import { Badge, Text, theme, Tooltip } from '@metorial/ui';
import { RiMailLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { formatLimit } from '../common/format';
import { LimitUsageBar } from '../common/limitUsageBar';
import {
  formatLastTrigger,
  formatSpendAlertTarget,
  type GatewaySpendAlert,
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

export let getAlertLimitUsage = (alert: GatewaySpendAlert) =>
  alert.limit.amount === null
    ? null
    : {
        metric: 'spend_usd' as const,
        amount: alert.limit.amount,
        used: alert.limit.used,
        interval: alert.limit.interval ?? undefined,
        mode: alert.limit.mode ?? undefined,
        resetsAt: alert.limit.resetsAt
      };

export let SpendAlertLimit = ({ alert }: { alert: GatewaySpendAlert }) => (
  <LimitLine>
    <Text size="1" color="gray600">
      {alert.limit.amount !== null && alert.limit.interval
        ? formatLimit({
            metric: 'spend_usd',
            amount: alert.limit.amount,
            interval: alert.limit.interval
          })
        : 'Limit removed'}
    </Text>
    {alert.limit.mode == 'monitor' && (
      <Badge color="gray" size="1">
        Monitor
      </Badge>
    )}
  </LimitLine>
);

export let SpendAlertTarget = ({ alert }: { alert: GatewaySpendAlert }) => (
  <div>
    <Text size="2" weight="strong">
      {formatSpendAlertTarget(alert)}
    </Text>
    <SpendAlertLimit alert={alert} />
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

export let SpendAlertRecipients = ({ alert }: { alert: GatewaySpendAlert }) => {
  let { labels, more } = summarizeRecipients(alert);
  let all = summarizeRecipients(alert, Infinity).labels;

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

export let SpendAlertLastSent = ({ alert }: { alert: GatewaySpendAlert }) => (
  <Text size="2" color={alert.lastTrigger ? undefined : 'gray600'}>
    {formatLastTrigger(alert.lastTrigger)}
  </Text>
);

export let SpendAlertRowSummary = ({ alert }: { alert: GatewaySpendAlert }) => {
  let usage = getAlertLimitUsage(alert);

  return (
    <Row>
      <div>
        <SpendAlertLimit alert={alert} />
        <Meta>
          <ThresholdChips thresholds={alert.thresholds} />
          <SpendAlertRecipients alert={alert} />
          {!alert.enabled && (
            <Badge color="gray" size="1">
              Disabled
            </Badge>
          )}
        </Meta>
      </div>
      {usage && <LimitUsageBar limit={usage} />}
    </Row>
  );
};
