import { theme } from '@metorial/ui';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useInstanceContext } from '../../../lib/dataList';
import { modelHref, virtualModelHref } from './links';
import {
  LabLogo,
  ModelPatternIcon,
  VirtualModelIcon,
  type GatewayLogoEntity,
  type GatewayLogoSize
} from './logos';

let Chip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
  color: ${theme.colors.gray900};
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
`;

let ChipLink = styled(Link)`
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  color: inherit;
  text-decoration: none;

  &&&,
  &&&:hover,
  &&&:focus {
    border-bottom: none;
  }

  &:hover [data-label] {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
`;

let Label = styled.span<{ $mono?: boolean }>`
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: ${p =>
    p.$mono ? "'JetBrains Mono', 'SFMono-Regular', Menlo, monospace" : 'inherit'};
  font-size: ${p => (p.$mono ? '12px' : 'inherit')};
`;

export let labSlugFromModel = (modelSlug: string) =>
  modelSlug.includes('/') ? modelSlug.split('/')[0] : modelSlug;

export let ModelChip = ({
  slug,
  name,
  lab,
  virtualModel,
  virtualModelId,
  pattern,
  link = true,
  logoSize = 20
}: {
  slug: string;
  name?: string | null;
  lab?: GatewayLogoEntity | null;
  virtualModel?: boolean;
  virtualModelId?: string | null;
  pattern?: boolean;
  link?: boolean;
  logoSize?: GatewayLogoSize;
}) => {
  let { organization, project, instance } = useInstanceContext();
  let isVirtual = virtualModel || !!virtualModelId;

  if (pattern) {
    return (
      <Chip>
        <ModelPatternIcon size={logoSize} />
        <Label $mono>{slug}</Label>
      </Chip>
    );
  }

  let content = isVirtual ? (
    <Chip>
      <VirtualModelIcon size={logoSize} />
      <Label $mono data-label>
        {slug}
      </Label>
    </Chip>
  ) : (
    <Chip>
      <LabLogo lab={lab ?? labSlugFromModel(slug)} size={logoSize} />
      <Label data-label>{name || slug}</Label>
    </Chip>
  );

  if (!link) return content;

  let context = { organization, project, instance };
  let to = isVirtual
    ? virtualModelHref(context, virtualModelId ?? slug)
    : modelHref(context, slug);

  return (
    <ChipLink to={to} onClick={event => event.stopPropagation()}>
      {content}
    </ChipLink>
  );
};
