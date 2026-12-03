import { Text, theme } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';
import { LabLogo, ModelPatternIcon, ProviderLogo } from '../common/logos';
import { labSlugFromModel } from '../common/modelChip';
import { type ModelAccessTargetKind, targetKindLabels } from './lib';

let Wrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`;

let Labels = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

let Slug = styled.span`
  overflow: hidden;
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  color: ${theme.colors.gray900};
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export let TargetIcon = ({
  target
}: {
  target: { kind: ModelAccessTargetKind; slug: string; logoUrl?: string | null };
}) => {
  if (target.kind == 'provider') {
    return (
      <ProviderLogo provider={{ slug: target.slug, logoUrl: target.logoUrl }} size={24} />
    );
  }

  if (target.kind == 'family') return <ModelPatternIcon size={24} />;

  let labSlug = target.kind == 'lab' ? target.slug : labSlugFromModel(target.slug);
  return <LabLogo lab={labSlug} size={24} />;
};

export let TargetLabel = ({
  target,
  name,
  detail
}: {
  target: { kind: ModelAccessTargetKind; slug: string; logoUrl?: string | null };
  name?: string;
  detail?: React.ReactNode;
}) => (
  <Wrapper>
    <TargetIcon target={target} />
    <Labels>
      {name && name != target.slug ? (
        <>
          <Text size="2" weight="medium">
            {name}
          </Text>
          <Slug title={target.slug}>{target.slug}</Slug>
        </>
      ) : (
        <>
          <Slug title={target.slug}>{target.slug}</Slug>
          <Text size="1" color="gray600">
            {detail ?? targetKindLabels[target.kind]}
          </Text>
        </>
      )}
    </Labels>
  </Wrapper>
);
