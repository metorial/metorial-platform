import { renderWithPagination } from '@metorial/data-hooks';
import { useAiGatewayVirtualModels } from '@metorial/state';
import { Button, theme } from '@metorial/ui';
import { ItemGrid } from '@metorial/ui-product';
import { RiAddLine, RiGitMergeLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import { GatewayEmptyState } from '../common/emptyState';
import { useGatewayLinks } from '../common/links';
import type { VirtualModel } from './definition';
import { Mono } from './editor/styles';

let Slug = styled(Mono)`
  min-width: 0;
  overflow: hidden;
  color: ${theme.colors.gray650};
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

let VirtualModelCard = ({ virtualModel }: { virtualModel: VirtualModel }) => {
  let links = useGatewayLinks();

  return (
    <ItemGrid.Item
      variant="v2"
      title={virtualModel.name}
      entity={{ id: virtualModel.id }}
      href={links.virtualModelHref(virtualModel.id)}
      description={virtualModel.description}
      bottom={<Slug title={virtualModel.slug}>{virtualModel.slug}</Slug>}
    />
  );
};

export let VirtualModelList = ({
  instanceId,
  onCreate
}: {
  instanceId: string | null | undefined;
  onCreate?: () => void;
}) => {
  let virtualModels = useAiGatewayVirtualModels(instanceId, {});

  return (
    <>
      {renderWithPagination(virtualModels, {
        emptyState: (
          <GatewayEmptyState
            icon={<RiGitMergeLine />}
            eyebrow="Virtual Models"
            title="Route requests with rules"
            description="Send easy prompts to cheap models and hard ones to premium models, split traffic for A/B tests, or move long documents to long-context models, all behind one model name."
            actions={
              onCreate ? (
                <Button size="2" iconLeft={<RiAddLine />} onClick={() => onCreate()}>
                  Create Virtual Model
                </Button>
              ) : undefined
            }
          />
        )
      })(({ data }) => (
        <ItemGrid.Root width="300px">
          {data.items.map(virtualModel => (
            <VirtualModelCard key={virtualModel.id} virtualModel={virtualModel} />
          ))}
        </ItemGrid.Root>
      ))}
    </>
  );
};
