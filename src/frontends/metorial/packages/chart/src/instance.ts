import type ApexCharts from 'apexcharts';
import type { ApexOptions } from 'apexcharts';
import type { RefObject } from 'react';

export let captureChartInstance = (
  options: ApexOptions,
  chartRef: RefObject<ApexCharts | null>
): ApexOptions => {
  let events = options.chart?.events ?? {};
  let capture = (context: ApexCharts) => {
    chartRef.current = context;
  };

  return {
    ...options,
    chart: {
      ...options.chart,
      events: {
        ...events,
        mounted: (context, config) => {
          capture(context);
          events.mounted?.(context, config);
        },
        updated: (context, config) => {
          capture(context);
          events.updated?.(context, config);
        }
      }
    }
  };
};
