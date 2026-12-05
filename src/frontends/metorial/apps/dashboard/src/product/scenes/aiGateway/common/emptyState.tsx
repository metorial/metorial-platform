import { theme } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';

let Wrapper = styled.div<{ $compact?: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: ${p => (p.$compact ? '40px 20px' : '70px 20px')};
  border: 1px dashed ${theme.colors.gray450};
  border-radius: 12px;
  background: ${theme.colors.gray100};
  text-align: center;
`;

let IconBox = styled.div`
  width: 52px;
  height: 52px;
  margin-bottom: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 14px;
  background: ${theme.colors.background};
  box-shadow: ${theme.shadows.small};
  color: ${theme.colors.gray700};

  svg {
    width: 24px;
    height: 24px;
  }
`;

let Eyebrow = styled.div`
  font-size: 12px;
  font-weight: 600;
  color: ${theme.colors.gray600};
  text-transform: uppercase;
  letter-spacing: 0.04em;
`;

let Title = styled.h3`
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: ${theme.colors.foreground};
`;

let Description = styled.p`
  margin: 0 0 8px;
  max-width: 460px;
  color: ${theme.colors.gray650};
  font-size: 14px;
  line-height: 1.5;
`;

let Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
`;

export let GatewayEmptyState = ({
  icon,
  eyebrow,
  title,
  description,
  actions,
  compact
}: {
  icon: React.ReactNode;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  compact?: boolean;
}) => (
  <Wrapper $compact={compact}>
    <IconBox>{icon}</IconBox>
    {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
    <Title>{title}</Title>
    {description && <Description>{description}</Description>}
    {actions && <Actions>{actions}</Actions>}
  </Wrapper>
);
