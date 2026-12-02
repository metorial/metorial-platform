import { renderWithLoader } from '@metorial/data-hooks';
import { useAiGatewayVirtualModels, useAiGatewayZdrCheck } from '@metorial/state';
import { Button, Callout, Flex, Text } from '@metorial/ui';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useGatewayLinks } from '../common/links';
import { getZdrAffectedModels, getZdrTargetModels } from './zdrImpact';

let ZdrModelChecks = ({
  instanceId,
  virtualModels
}: {
  instanceId: string;
  virtualModels: Parameters<typeof getZdrTargetModels>[0];
}) => {
  let links = useGatewayLinks();
  let targets = useMemo(() => getZdrTargetModels(virtualModels), [virtualModels]);
  let checks = useAiGatewayZdrCheck(instanceId, targets.models);

  if (!targets.models.length) {
    return (
      <Callout color="gray">
        None of your virtual models route to a specific model yet, so nothing is affected.
      </Callout>
    );
  }

  return renderWithLoader({ checks })(({ checks }) => {
    let affected = getZdrAffectedModels(virtualModels, checks.data);

    if (!affected.length) {
      return (
        <Callout color="gray">
          Every model your virtual models route to has a provider with zero data retention.
          {targets.truncated ? ' Only the first 30 models were checked.' : ''}
        </Callout>
      );
    }

    let count = new Set(affected.flatMap(item => item.virtualModels.map(vm => vm.id))).size;

    return (
      <Callout color="orange">
        <Flex direction="column" gap={8}>
          <Text size="2" weight="strong">
            {count == 1
              ? '1 virtual model is affected'
              : `${count} virtual models are affected`}
          </Text>

          {affected.map(item => (
            <Flex key={item.model} direction="column" gap={6}>
              <Text size="2">
                {item.virtualModels.map(vm => vm.slug).join(', ')}{' '}
                {item.virtualModels.length == 1 ? 'routes' : 'route'} to{' '}
                <code>{item.model}</code>, which no zero data retention provider serves. Those
                requests use the next model instead.
              </Text>

              <Flex gap={6} wrap="wrap">
                {item.virtualModels.map(vm => (
                  <Link key={vm.id} to={links.virtualModelHref(vm.id)}>
                    <Button as="span" size="1" variant="outline">
                      Review {vm.name}
                    </Button>
                  </Link>
                ))}
              </Flex>
            </Flex>
          ))}

          {targets.truncated ? (
            <Text size="1" color="gray600">
              Only the first 30 models were checked.
            </Text>
          ) : null}
        </Flex>
      </Callout>
    );
  });
};

export let ZdrImpactCallout = ({ instanceId }: { instanceId: string }) => {
  let virtualModels = useAiGatewayVirtualModels(instanceId, { limit: 100 });

  return renderWithLoader({ virtualModels })(({ virtualModels }) => (
    <ZdrModelChecks instanceId={instanceId} virtualModels={virtualModels.data.items} />
  ));
};
