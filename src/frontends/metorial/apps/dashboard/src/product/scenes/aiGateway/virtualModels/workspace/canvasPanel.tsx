import { floatingSurface, floatingTokens, NavIconButton, theme } from '@metorial/ui';
import { RiCloseLine } from '@remixicon/react';
import type { ReactNode, Ref } from 'react';
import styled from 'styled-components';
import { monoFont } from '../editor/styles';

export let canvasPanelWidth = 380;

export let canvasPanelGap = 14;

export let canvasChromeHeight = 68;

export let inspectorPanelWidth = 'min(440px, 55%)';

export let inspectorOpenDuration = 260;

let Root = styled.aside<{ $inspector?: boolean }>`
  ${floatingSurface};
  position: absolute;
  z-index: 30;
  top: ${canvasChromeHeight}px;
  right: ${canvasPanelGap}px;
  bottom: ${canvasPanelGap}px;
  display: flex;
  flex-direction: column;
  width: ${p => (p.$inspector ? inspectorPanelWidth : `${canvasPanelWidth}px`)};
  max-width: calc(100% - ${canvasPanelGap * 2}px);
  overflow: hidden;
  border-radius: 10px;
  --canvas-panel-slide: ${p => (p.$inspector ? '24px' : '12px')};
  animation: canvas-panel-in ${p => (p.$inspector ? inspectorOpenDuration : 280)}ms
    ${floatingTokens.ease};

  @keyframes canvas-panel-in {
    from {
      opacity: 0;
      transform: translateX(var(--canvas-panel-slide));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

let Header = styled.header`
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 6px 0 12px;
  border-bottom: 1px solid ${theme.colors.gray300};

  > svg {
    flex: 0 0 auto;
    width: 16px;
    height: 16px;
    color: ${theme.colors.gray700};
  }
`;

let Heading = styled.div`
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
`;

let Eyebrow = styled.span`
  flex: 0 0 auto;
  color: ${theme.colors.gray650};
  font-size: 12.5px;
  font-weight: 500;
`;

let Title = styled.span<{ $mono?: boolean }>`
  overflow: hidden;
  font-family: ${p => (p.$mono ? monoFont : 'inherit')};
  font-size: ${p => (p.$mono ? '12.5px' : '13.5px')};
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

let Actions = styled.div`
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 2px;
`;

let Body = styled.div<{ $flush?: boolean }>`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${p => (p.$flush ? '0' : '16px')};
  min-height: 0;
  padding: ${p => (p.$flush ? '0' : '16px 16px 20px')};
  overflow-y: auto;
`;

let Footer = styled.footer`
  flex: 0 0 auto;
  padding: 10px 12px;
  border-top: 1px solid ${theme.colors.gray300};
`;

export let CanvasPanel = (p: {
  label: string;
  icon: ReactNode;
  eyebrow?: ReactNode;
  title: ReactNode;
  mono?: boolean;
  actions?: ReactNode;
  footer?: ReactNode;
  flush?: boolean;
  inspector?: boolean;
  panelRef?: Ref<HTMLElement>;
  onClose: () => void;
  children: ReactNode;
}) => (
  <Root ref={p.panelRef} $inspector={p.inspector} aria-label={p.label}>
    <Header>
      {p.icon}
      <Heading>
        {p.eyebrow && <Eyebrow>{p.eyebrow}</Eyebrow>}
        <Title $mono={p.mono}>{p.title}</Title>
      </Heading>
      <Actions>
        {p.actions}
        <NavIconButton icon={<RiCloseLine />} label="Close" onClick={p.onClose} />
      </Actions>
    </Header>
    <Body $flush={p.flush}>{p.children}</Body>
    {p.footer && <Footer>{p.footer}</Footer>}
  </Root>
);
