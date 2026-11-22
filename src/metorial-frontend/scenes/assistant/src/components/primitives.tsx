import { theme } from '@metorial/ui';
import { RiArrowRightSLine } from '@remixicon/react';
import React, { useLayoutEffect, useRef, useState } from 'react';
import styled, { css, keyframes } from 'styled-components';

export let ease = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
export let monoFont = `'JetBrains Mono', 'SFMono-Regular', Consolas, Menlo, monospace`;
export let shadowSmall = '0 1px 4px rgba(0, 0, 0, 0.08)';
export let shadowMedium =
  '0 1px 2px rgba(15, 23, 42, 0.05), 0 8px 24px rgba(15, 23, 42, 0.07)';

let spin = keyframes`
  to { transform: rotate(360deg); }
`;

let shimmer = keyframes`
  from { background-position: 110% 0; }
  to { background-position: -110% 0; }
`;

export let fadeUp = keyframes`
  from { opacity: 0; transform: translateY(4px); }
`;

export let fadeIn = keyframes`
  from { opacity: 0; }
`;

export let enterAnimation = css`
  animation: ${fadeUp} 0.32s ${ease} both;
`;

export let IconButton = styled.button<{ $size?: 'sm' | 'md'; $active?: boolean }>`
  width: ${p => (p.$size == 'sm' ? 24 : 28)}px;
  height: ${p => (p.$size == 'sm' ? 24 : 28)}px;
  border-radius: ${p => (p.$size == 'sm' ? 6 : 7)}px;
  display: inline-grid;
  place-items: center;
  flex: none;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  color: ${p => (p.$active ? theme.colors.gray900 : theme.colors.gray650)};
  font-size: ${p => (p.$size == 'sm' ? 14 : 16)}px;
  transition:
    background 0.15s,
    color 0.15s;

  svg {
    width: 1em;
    height: 1em;
  }

  &:hover:not(:disabled) {
    background: ${theme.colors.gray250};
    color: ${theme.colors.foreground};
  }

  &:disabled {
    opacity: 0.35;
    cursor: default;
  }
`;

export let Spinner = styled.span`
  width: 12px;
  height: 12px;
  flex: none;
  border-radius: 50%;
  border: 1.5px solid ${theme.colors.gray400};
  border-top-color: ${theme.colors.gray800};
  animation: ${spin} 0.7s linear infinite;
`;

export let Shimmer = styled.span`
  background: linear-gradient(
    90deg,
    ${theme.colors.gray600} 0%,
    ${theme.colors.gray600} 35%,
    ${theme.colors.gray900} 50%,
    ${theme.colors.gray600} 65%,
    ${theme.colors.gray600} 100%
  );
  background-size: 220% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent !important;
  animation: ${shimmer} 1.9s linear infinite;
`;

export let Kbd = styled.kbd`
  font-family: inherit;
  font-size: 10.5px;
  padding: 1px 5px;
  border: 1px solid ${theme.colors.gray400};
  border-bottom-width: 2px;
  border-radius: 4px;
  background: ${theme.colors.background};
  color: ${theme.colors.gray700};
`;

let ChevronIcon = styled(RiArrowRightSLine)<{ $open: boolean }>`
  flex: none;
  width: 15px;
  height: 15px;
  color: ${theme.colors.gray550};
  transform: rotate(${p => (p.$open ? 90 : 0)}deg);
  transition: transform 0.2s ${ease};
`;

export let Chevron = (p: { open: boolean; className?: string }) => (
  <ChevronIcon $open={p.open} className={p.className} />
);

let CollapseRoot = styled.div<{ $open: boolean; $duration: number }>`
  display: grid;
  grid-template-rows: ${p => (p.$open ? '1fr' : '0fr')};
  opacity: ${p => (p.$open ? 1 : 0)};
  transition:
    grid-template-rows ${p => p.$duration}s ${ease},
    opacity ${p => p.$duration * 0.72}s ease;
  ${p =>
    !p.$open &&
    css`
      pointer-events: none;
    `}
`;

let CollapseInner = styled.div<{ $clip: boolean }>`
  overflow: ${p => (p.$clip ? 'hidden' : 'visible')};
  min-height: 0;
`;

let AutoHeightRoot = styled.div<{ $animating: boolean }>`
  transition: height 0.34s ${ease};
  overflow: ${p => (p.$animating ? 'hidden' : 'visible')};
`;

export let AutoHeight = (p: { children: React.ReactNode; className?: string }) => {
  let innerRef = useRef<HTMLDivElement>(null);
  let heightRef = useRef<number | null>(null);
  let [height, setHeight] = useState<number | null>(null);
  let [animating, setAnimating] = useState(false);

  useLayoutEffect(() => {
    let inner = innerRef.current;
    if (!inner) return;

    let timeout: number | undefined;
    let observer = new ResizeObserver(() => {
      let next = inner.offsetHeight;
      if (heightRef.current == next) return;

      if (heightRef.current != null) {
        setAnimating(true);
        window.clearTimeout(timeout);
        timeout = window.setTimeout(() => setAnimating(false), 360);
      }

      heightRef.current = next;
      setHeight(next);
    });

    observer.observe(inner);
    return () => {
      observer.disconnect();
      window.clearTimeout(timeout);
    };
  }, []);

  return (
    <AutoHeightRoot
      $animating={animating}
      className={p.className}
      style={{ height: height ?? 'auto' }}
    >
      <div ref={innerRef}>{p.children}</div>
    </AutoHeightRoot>
  );
};

export let Collapse = (p: {
  open: boolean;
  children: React.ReactNode;
  duration?: number;
  keepMounted?: boolean;
  className?: string;
}) => {
  let duration = p.duration ?? 0.28;
  let [hasOpened, setHasOpened] = useState(p.open);
  let [settled, setSettled] = useState(p.open);
  if (p.open && !hasOpened) setHasOpened(true);

  useLayoutEffect(() => {
    if (!p.open) {
      setSettled(false);
      return;
    }

    let timeout = window.setTimeout(() => setSettled(true), duration * 1000 + 40);
    return () => window.clearTimeout(timeout);
  }, [p.open, duration]);

  return (
    <CollapseRoot
      $open={p.open}
      $duration={duration}
      className={p.className}
      aria-hidden={!p.open}
    >
      <CollapseInner $clip={!p.open || !settled}>
        {hasOpened || p.keepMounted ? p.children : null}
      </CollapseInner>
    </CollapseRoot>
  );
};
