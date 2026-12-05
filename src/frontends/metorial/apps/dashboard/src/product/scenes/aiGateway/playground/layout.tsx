import { floatingSurface, theme } from '@metorial/ui';
import { RiArrowDownSLine } from '@remixicon/react';
import React, { type RefObject, useLayoutEffect, useState } from 'react';
import styled, { css } from 'styled-components';

export let floatingColumnWidth = 304;

let floatingColumnInset = 12;
let compactWidth = 1000;

export let useIsCompact = (ref: RefObject<HTMLElement | null>) => {
  let [compact, setCompact] = useState(false);

  useLayoutEffect(() => {
    let element = ref.current;
    if (!element) return;

    let observer = new ResizeObserver(([entry]) =>
      setCompact(entry.contentRect.width < compactWidth)
    );
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return compact;
};

export let PlaygroundRoot = styled.div`
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: ${theme.colors.background};
`;

export let PlaygroundCanvas = styled.div<{ $compact: boolean }>`
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  --playground-reserve: ${p =>
    p.$compact ? '0px' : `${floatingColumnWidth + floatingColumnInset}px`};
`;

export let PlaygroundBand = styled.div`
  flex-shrink: 0;
  padding-right: var(--playground-reserve, 0px);
`;

export let PlaygroundTopBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
  height: 56px;
  padding: 0 calc(16px + var(--playground-reserve, 0px)) 0 24px;
`;

export let PlaygroundTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;

  h1 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: ${theme.colors.foreground};
  }
`;

export let PlaygroundColumn = styled.div`
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  padding: 0 24px;
  box-sizing: border-box;
`;

export let PlaygroundNotices = styled(PlaygroundColumn)`
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-shrink: 0;
  padding-bottom: 12px;
`;

export let PlaygroundFooterNote = styled.div`
  padding: 8px 0 12px;
  font-size: 11.5px;
  color: ${theme.colors.gray600};
  text-align: center;
`;

export let FloatingColumn = styled.aside`
  position: absolute;
  top: ${floatingColumnInset}px;
  right: ${floatingColumnInset}px;
  bottom: ${floatingColumnInset}px;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: ${floatingColumnWidth}px;
  overflow-y: auto;
  scrollbar-width: none;
  pointer-events: none;

  &::-webkit-scrollbar {
    display: none;
  }

  > * {
    pointer-events: auto;
  }
`;

export let FloatingStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

let BoxRoot = styled.section<{ $flat?: boolean }>`
  flex: 0 0 auto;
  overflow: hidden;
  border-radius: 10px;

  ${p =>
    p.$flat
      ? css`
          border: 1px solid ${theme.colors.gray350};
        `
      : floatingSurface}
`;

let BoxHeader = styled.button`
  all: unset;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 40px;
  padding: 0 10px 0 12px;
  cursor: pointer;
  user-select: none;

  &:focus-visible {
    outline: 2px solid ${theme.colors.primary};
    outline-offset: -2px;
    border-radius: 10px;
  }
`;

let BoxTitle = styled.span`
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 600;
  color: ${theme.colors.foreground};
`;

let BoxSummary = styled.span`
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  color: ${theme.colors.gray650};
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

let Chevron = styled.span<{ $open: boolean }>`
  display: inline-flex;
  flex-shrink: 0;
  margin-left: auto;
  color: ${theme.colors.gray600};
  transform: rotate(${p => (p.$open ? '0deg' : '-90deg')});
  transition: transform 0.2s ease;

  svg {
    width: 16px;
    height: 16px;
  }
`;

let BoxBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 0 12px 12px;
`;

export let FloatingBox = ({
  title,
  summary,
  open,
  onToggle,
  flat,
  children
}: {
  title: string;
  summary?: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  flat?: boolean;
  children: React.ReactNode;
}) => (
  <BoxRoot $flat={flat}>
    <BoxHeader type="button" aria-expanded={open} onClick={onToggle}>
      <BoxTitle>{title}</BoxTitle>
      {!open && summary && <BoxSummary>{summary}</BoxSummary>}
      <Chevron $open={open}>
        <RiArrowDownSLine />
      </Chevron>
    </BoxHeader>

    {open && <BoxBody>{children}</BoxBody>}
  </BoxRoot>
);
