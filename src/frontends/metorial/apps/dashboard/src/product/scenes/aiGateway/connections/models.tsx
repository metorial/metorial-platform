import { renderWithPagination } from '@metorial/data-hooks';
import { useAiGatewayModelOfferingsList } from '@metorial/state';
import { Badge, Text, theme, Tooltip } from '@metorial/ui';
import { Box, Table } from '@metorial/ui-product';
import React from 'react';
import styled from 'styled-components';
import { useGatewayAccess } from '../common/access';
import { formatContext, formatCount, formatPricePerMillion } from '../common/format';
import { useGatewayLinks } from '../common/links';
import { ModelChip } from '../common/modelChip';
import { recentDays } from '../catalog/range';
import { getEffectiveTextRates } from '../catalog/pricing';
import { useRecentUsageBy } from './data';
import type { ConnectionDetail } from './shared';

let sourceLabels = {
  multiplier: 'Multiplier from this connection’s pricing',
  model: 'Price set on this connection'
};

let TableEmpty = styled.div`
  padding: 20px;
`;

let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray700};
`;

let Price = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

export let ConnectionModels = ({ connection }: { connection: ConnectionDetail }) => {
  let access = useGatewayAccess();
  let links = useGatewayLinks();
  let offerings = useAiGatewayModelOfferingsList(access.instanceId, {
    provider: connection.provider.slug
  });
  let usage = useRecentUsageBy(access.instanceId, 'model', {
    providerConnectionId: connection.id
  });

  return (
    <Box
      title="Models"
      description={`What ${connection.provider.name} offers through this connection, at the prices the gateway reports for it.`}
      noPadding
    >
      {renderWithPagination(offerings, {
        emptyState: (
          <TableEmpty>
            <Text size="2" color="gray600">
              {connection.provider.name} doesn’t offer any models in the catalog right now.
            </Text>
          </TableEmpty>
        )
      })(({ data }) => (
        <Table
          headers={[
            'Model',
            'Model ID',
            'Input / 1M',
            'Output / 1M',
            'Context',
            `Requests · ${recentDays}d`
          ]}
          data={data.items.map(offering => {
            let modelSlug = offering.model?.slug;
            let rates = getEffectiveTextRates(
              offering.pricing,
              connection.pricingOverride,
              modelSlug
            );
            let custom =
              rates.source == 'catalog' ? null : (
                <Tooltip content={sourceLabels[rates.source]}>
                  <span>
                    <Badge color="purple" size="1">
                      Custom
                    </Badge>
                  </span>
                </Tooltip>
              );

            return {
              href: modelSlug ? links.modelHref(modelSlug) : undefined,
              data: [
                modelSlug ? (
                  <ModelChip
                    key="model"
                    slug={modelSlug}
                    name={offering.displayName}
                    link={false}
                  />
                ) : (
                  <Text key="model" size="2">
                    {offering.displayName ?? offering.vendorModelId}
                  </Text>
                ),
                <Mono key="vendor">{offering.vendorModelId}</Mono>,
                <Price key="input">
                  {formatPricePerMillion(rates.input)}
                  {custom}
                </Price>,
                formatPricePerMillion(rates.output),
                formatContext(offering.contextWindow),
                formatCount(modelSlug ? (usage.rows.get(modelSlug)?.requests ?? 0) : 0)
              ]
            };
          })}
        />
      ))}
    </Box>
  );
};
