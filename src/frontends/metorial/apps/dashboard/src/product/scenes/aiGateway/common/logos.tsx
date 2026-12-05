import { resolveImageUrl } from '@metorial/frontend-config';
import { useAiGatewayLabs, useAiGatewayProviders, useCurrentInstance } from '@metorial/state';
import { Logo, theme } from '@metorial/ui';
import { RiAsterisk, RiGitMergeLine } from '@remixicon/react';
import { useState } from 'react';
import styled from 'styled-components';

let Tile = styled.span<{ $size: number; $dark?: boolean }>`
  width: ${p => p.$size}px;
  height: ${p => p.$size}px;
  border-radius: ${p => Math.round(p.$size * 0.28)}px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  border: 1px solid ${p => (p.$dark ? theme.colors.gray900 : theme.colors.gray400)};
  background: ${p => (p.$dark ? theme.colors.gray900 : theme.colors.background)};
  color: ${theme.colors.gray800};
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
  name,
  logoUrl,
  size
}: {
  name: string;
  logoUrl: string | null | undefined;
  size: number;
}) => {
  let [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);

  if (logoUrl && failedLogoUrl != logoUrl) {
    return (
      <Tile $size={size} title={name}>
        <Img
          $size={size}
          src={resolveImageUrl(logoUrl)}
          alt={name}
          onError={() => setFailedLogoUrl(logoUrl)}
        />
      </Tile>
    );
  }

  return (
    <Tile $size={size} title={name} aria-label={name} role="img">
      {monogram(name)}
    </Tile>
  );
};

export type GatewayLogoSize = 16 | 20 | 24 | 28 | 48;

export type GatewayLogoEntity =
  string | { slug: string; name?: string; logoUrl?: string | null };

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
  let { slug, name, logoUrl } = toEntity(lab);
  let instance = useCurrentInstance();
  let labs = useAiGatewayLabs(logoUrl === undefined ? instance.data?.id : null);
  let found = labs.data?.items.find(item => item.slug == slug);

  return (
    <EntityLogo
      name={name ?? found?.name ?? slug}
      logoUrl={logoUrl === undefined ? found?.logoUrl : logoUrl}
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
  let { slug, name, logoUrl } = toEntity(provider);
  let isMetorial = slug == 'metorial';
  let instance = useCurrentInstance();
  let providers = useAiGatewayProviders(
    logoUrl === undefined && !isMetorial ? instance.data?.id : null
  );

  if (isMetorial) return <MetorialLogoTile size={size} />;

  let found = providers.data?.items.find(item => item.slug == slug);

  return (
    <EntityLogo
      name={name ?? found?.name ?? slug}
      logoUrl={logoUrl === undefined ? found?.logoUrl : logoUrl}
      size={size}
    />
  );
};

export let ModelPatternIcon = ({ size = 20 }: { size?: GatewayLogoSize }) => (
  <Tile $size={size} title="Model pattern" aria-label="Model pattern" role="img">
    <RiAsterisk size={Math.round(size * 0.6)} color={theme.colors.gray800} />
  </Tile>
);

export let VirtualModelIcon = ({ size = 20 }: { size?: GatewayLogoSize }) => (
  <Tile $size={size} $dark title="Virtual model" aria-label="Virtual model" role="img">
    <RiGitMergeLine size={Math.round(size * 0.6)} color={theme.colors.white900} />
  </Tile>
);
