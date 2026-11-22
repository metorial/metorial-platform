import { theme } from '@metorial/ui';
import React, { useLayoutEffect, useState } from 'react';
import styled from 'styled-components';
import type { Density } from './dock';

let sidebarMaxWidth = 560;

export let useDensity = (ref: React.RefObject<HTMLElement | null>) => {
  let [density, setDensity] = useState<Density>('page');

  useLayoutEffect(() => {
    let element = ref.current;
    if (!element) return;

    let update = () => setDensity(element.clientWidth < sidebarMaxWidth ? 'sidebar' : 'page');
    update();

    let observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return density;
};

export let Stage = styled.div`
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: ${theme.colors.background};
  font-size: 14px;
  color: ${theme.colors.foreground};
`;

export let ScrollArea = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
`;

let ColumnRoot = styled.div<{ $density: Density }>`
  width: 100%;
  max-width: 740px;
  margin: 0 auto;
  padding: 0 ${p => (p.$density == 'sidebar' ? 14 : 28)}px;
  box-sizing: border-box;
`;

export let Column = ColumnRoot;

export let getAgentShortName = (name: string) =>
  name.replace(/\s+(assistant|agent)$/i, '').trim() || name;
