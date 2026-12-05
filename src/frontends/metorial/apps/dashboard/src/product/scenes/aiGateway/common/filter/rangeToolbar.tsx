import { MetricsToolbar, type MetricsQuery } from '@metorial/metrics-page';
import React from 'react';
import {
  gatewayIntervals,
  gatewayMaxPoints,
  gatewayMaxSpanMs,
  gatewayRangePresets,
  useGatewayRetentionMs
} from './range';

export let GatewayRangeToolbar = ({
  value,
  onChange,
  retentionDays,
  hideInterval,
  start,
  end,
  size = '2',
  justify
}: {
  value: MetricsQuery;
  onChange: (value: MetricsQuery) => void;
  retentionDays?: number | null;
  hideInterval?: boolean;
  start?: React.ReactNode;
  end?: React.ReactNode;
  size?: '1' | '2' | '3';
  justify?: 'between' | 'end';
}) => {
  let retentionMs = useGatewayRetentionMs(retentionDays);

  return (
    <MetricsToolbar
      value={value}
      onChange={onChange}
      presets={gatewayRangePresets}
      intervals={gatewayIntervals}
      hideInterval={hideInterval}
      maxPoints={gatewayMaxPoints}
      retentionMs={retentionMs}
      maxSpanMs={gatewayMaxSpanMs}
      start={start}
      end={end}
      size={size}
      justify={justify}
    />
  );
};
