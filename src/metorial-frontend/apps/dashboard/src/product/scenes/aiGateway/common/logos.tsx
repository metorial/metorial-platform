import { resolveImageUrl } from '@metorial/frontend-config';
import { useAiGatewayLabs, useAiGatewayProviders, useCurrentInstance } from '@metorial/state';
import { Logo, theme, type ColorType } from '@metorial/ui';
import {
  RiAmazonFill,
  RiGitMergeLine,
  RiGoogleFill,
  RiMetaFill,
  RiMicrosoftFill,
  RiOpenaiFill,
  RiPerplexityFill
} from '@remixicon/react';
import React, { useState } from 'react';
import styled from 'styled-components';

type Icon = React.ComponentType<{ size?: number | string }>;

type Mark = { icon?: Icon; mono?: string; color?: ColorType };

let marks: Record<string, Mark> = {
  openai: { icon: RiOpenaiFill },
  anthropic: { mono: 'A\\', color: 'orange' },
  google: { icon: RiGoogleFill, color: 'blue' },
  'google-ai-studio': { icon: RiGoogleFill, color: 'blue' },
  'google-vertex': { icon: RiGoogleFill, color: 'blue' },
  meta: { icon: RiMetaFill, color: 'indigo' },
  microsoft: { icon: RiMicrosoftFill, color: 'blue' },
  azure: { icon: RiMicrosoftFill, color: 'blue' },
  amazon: { icon: RiAmazonFill, color: 'orange' },
  bedrock: { icon: RiAmazonFill, color: 'orange' },
  perplexity: { icon: RiPerplexityFill, color: 'cyan' },
  mistral: { mono: 'M', color: 'orange' },
  deepseek: { mono: 'DS', color: 'indigo' },
  xai: { mono: 'x' },
  qwen: { mono: 'Q', color: 'purple' },
  alibaba: { mono: 'Q', color: 'purple' },
  groq: { mono: 'g', color: 'orange' },
  together: { mono: 'T', color: 'indigo' },
  fireworks: { mono: 'F', color: 'purple' },
  cerebras: { mono: 'C', color: 'orange' },
  deepinfra: { mono: 'DI', color: 'indigo' },
  cohere: { mono: 'co', color: 'green' }
};

let Tile = styled.span<{ $size: number; $color?: ColorType; $dark?: boolean }>`
  width: ${p => p.$size}px;
  height: ${p => p.$size}px;
  border-radius: ${p => Math.round(p.$size * 0.28)}px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  border: 1px solid ${p => (p.$dark ? theme.colors.gray900 : theme.colors.gray400)};
  background: ${p =>
    p.$dark
      ? theme.colors.gray900
      : p.$color
        ? theme.colors[`${p.$color}300`]
        : theme.colors.background};
  color: ${p => (p.$color ? theme.colors[`${p.$color}900`] : theme.colors.gray800)};
  font-size: ${p => Math.round(p.$size * 0.42)}px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1;
  user-select: none;
`;

let Img = styled.img<{ $size: number }>`
  width: ${p => Math.round(p.$size * 0.72)}px;
  height: ${p => Math.round(p.$size * 0.72)}px;
  object-fit: contain;
`;

let monogram = (name: string) => {
  let words = name
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean);
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] ?? '?').slice(0, 2).replace(/^./, char => char.toUpperCase());
};

let EntityLogo = ({
  slug,
  name,
  logo,
  size
}: {
  slug: string;
  name: string;
  logo: string | null | undefined;
  size: number;
}) => {
  let [failedLogo, setFailedLogo] = useState<string | null>(null);

  if (logo && failedLogo != logo) {
    return (
      <Tile $size={size} title={name}>
        <Img
          $size={size}
          src={resolveImageUrl(logo)}
          alt={name}
          onError={() => setFailedLogo(logo)}
        />
      </Tile>
    );
  }

  let mark = marks[slug];
  let Icon = mark?.icon;

  return (
    <Tile $size={size} $color={mark?.color} title={name} aria-label={name} role="img">
      {Icon ? <Icon size={Math.round(size * 0.55)} /> : (mark?.mono ?? monogram(name))}
    </Tile>
  );
};

export type GatewayLogoSize = 20 | 24 | 28 | 48;

export type GatewayLogoEntity = string | { slug: string; name?: string; logo?: string | null };

let toEntity = (entity: GatewayLogoEntity) =>
  typeof entity == 'string' ? { slug: entity } : entity;

export let MetorialLogoTile = ({ size = 20 }: { size?: GatewayLogoSize }) => (
  <Tile $size={size} $dark title="Metorial" aria-label="Metorial" role="img">
    <Logo size={Math.round(size * 0.6)} color={theme.colors.white900} />
  </Tile>
);

export let LabLogo = ({
  lab,
  size = 20
}: {
  lab: GatewayLogoEntity;
  size?: GatewayLogoSize;
}) => {
  let { slug, name, logo } = toEntity(lab);
  let instance = useCurrentInstance();
  let labs = useAiGatewayLabs(logo === undefined ? instance.data?.id : null);
  let found = labs.data?.items.find(item => item.slug == slug);

  return (
    <EntityLogo
      slug={slug}
      name={name ?? found?.name ?? slug}
      logo={logo === undefined ? found?.logo : logo}
      size={size}
    />
  );
};

export let ProviderLogo = ({
  provider,
  size = 20
}: {
  provider: GatewayLogoEntity;
  size?: GatewayLogoSize;
}) => {
  let { slug, name, logo } = toEntity(provider);
  let isMetorial = slug == 'metorial';
  let instance = useCurrentInstance();
  let providers = useAiGatewayProviders(
    logo === undefined && !isMetorial ? instance.data?.id : null
  );

  if (isMetorial) return <MetorialLogoTile size={size} />;

  let found = providers.data?.items.find(item => item.slug == slug);

  return (
    <EntityLogo
      slug={slug}
      name={name ?? found?.name ?? slug}
      logo={logo === undefined ? found?.logo : logo}
      size={size}
    />
  );
};

export let VirtualModelIcon = ({ size = 20 }: { size?: GatewayLogoSize }) => (
  <Tile $size={size} $dark title="Virtual model" aria-label="Virtual model" role="img">
    <RiGitMergeLine size={Math.round(size * 0.6)} color={theme.colors.white900} />
  </Tile>
);
