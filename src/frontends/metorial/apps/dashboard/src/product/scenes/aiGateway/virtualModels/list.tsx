import { renderWithPagination } from '@metorial/data-hooks';
import { checkEdition } from '@metorial/editions';
import { useAiGatewayLabs, useAiGatewayVirtualModels } from '@metorial/state';
import { Button, theme } from '@metorial/ui';
import { ItemGrid } from '@metorial/ui-product';
import { RiAddLine, RiGitMergeLine } from '@remixicon/react';
import React from 'react';
import styled from 'styled-components';
import {
  ProviderAvatarStack,
  type ProviderAvatarStackEntry
} from '../../../lib/providerAvatarStack';
import { GatewayEmptyState } from '../common/emptyState';
import { useGatewayLinks } from '../common/links';
import { VirtualModelIcon } from '../common/logos';
import { labSlugFromModel } from '../common/modelChip';
import type { VirtualModel } from './definition';
import { Mono } from './editor/styles';

let catalogLogoBaseUrl = checkEdition('cloud') ? 'https://models.metorial.com/logos/' : null;

let Slug = styled(Mono)`
  min-width: 0;
  overflow: hidden;
  color: ${theme.colors.gray650};
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

let VirtualModelCard = ({
  virtualModel,
  labsBySlug
}: {
  virtualModel: VirtualModel;
  labsBySlug: ReadonlyMap<string, { name: string; logoUrl: string | null }>;
}) => {
  let links = useGatewayLinks();
  let logos = new Map<string, ProviderAvatarStackEntry>();

  for (let model of virtualModel.currentVersion?.targetModels ?? []) {
    let lab = labsBySlug.get(labSlugFromModel(model));
    if (!lab?.logoUrl) continue;

    let imageUrl = /^\/?logos\//.test(lab.logoUrl)
      ? catalogLogoBaseUrl && lab.logoUrl.replace(/^\/?logos\//, catalogLogoBaseUrl)
      : lab.logoUrl;
    let id = imageUrl ?? lab.name;
    if (logos.has(id)) continue;

    logos.set(id, { id, name: lab.name, imageUrl });
  }

  return (
    <ItemGrid.Item
      variant="v2"
      title={virtualModel.name}
      icon={
        logos.size ? (
          <ProviderAvatarStack providers={[...logos.values()]} size={24} withBackground />
        ) : (
          <VirtualModelIcon size={28} />
        )
      }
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
  let labs = useAiGatewayLabs(instanceId);
  let labsBySlug = new Map(labs.data?.items.map(lab => [lab.slug, lab]));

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
            <VirtualModelCard
              key={virtualModel.id}
              virtualModel={virtualModel}
              labsBySlug={labsBySlug}
            />
          ))}
        </ItemGrid.Root>
      ))}
    </>
  );
};
