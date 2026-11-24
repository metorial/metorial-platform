import { theme } from '@metorial/ui';
import styled, { css } from 'styled-components';

export let monoFont = "'JetBrains Mono', 'SFMono-Regular', Menlo, monospace";

export let CanvasFrame = styled.section`
  position: relative;
  display: flex;
  width: 100%;
  height: 640px;
  overflow: hidden;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
  background: ${theme.colors.gray100};

  .react-flow {
    font-family: inherit;
  }

  .react-flow__node {
    cursor: pointer;
  }

  .react-flow__handle {
    width: 8px;
    height: 8px;
    min-width: 0;
    min-height: 0;
    background: ${theme.colors.background};
    border: 1.5px solid ${theme.colors.gray550};
  }

  .react-flow__controls {
    box-shadow: none;
    border: 1px solid ${theme.colors.gray400};
    border-radius: 8px;
    overflow: hidden;
  }

  .react-flow__controls-button {
    width: 28px;
    height: 28px;
    border-bottom: 1px solid ${theme.colors.gray350};
  }

  .react-flow__edge-text {
    font-size: 11px;
    font-weight: 500;
    fill: ${theme.colors.gray700};
  }

  .react-flow__edge.vm-flow .react-flow__edge-path,
  .react-flow__edge.vm-match .react-flow__edge-path {
    stroke: ${theme.colors.blue800};
    stroke-width: 1.6;
  }

  .react-flow__edge.vm-match .react-flow__edge-text {
    fill: ${theme.colors.blue900};
  }

  .react-flow__edge.vm-default .react-flow__edge-path {
    stroke: ${theme.colors.gray600};
    stroke-width: 1.6;
  }

  .react-flow__edge.vm-chain .react-flow__edge-path {
    stroke: ${theme.colors.gray550};
    stroke-dasharray: 4 4;
  }

  .react-flow__edge.vm-chain .react-flow__edge-text {
    fill: ${theme.colors.gray650};
  }
`;

export let CanvasArea = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;
`;

type NodeKind = 'request' | 'decision' | 'rule' | 'fallback' | 'model';

let nodeWidths: Record<NodeKind, number> = {
  request: 200,
  decision: 240,
  rule: 300,
  fallback: 300,
  model: 250
};

export let NodeCard = styled.div<{ $kind: NodeKind; $selected: boolean; $invalid: boolean }>`
  position: relative;
  box-sizing: border-box;
  width: ${p => nodeWidths[p.$kind]}px;
  padding: ${p => (p.$kind == 'model' ? '9px 12px' : '10px 12px')};
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
  background: ${theme.colors.background};
  box-shadow: ${theme.shadows.small};
  color: ${theme.colors.foreground};
  font-size: 13px;
  transition:
    border-color 0.1s,
    box-shadow 0.1s;

  ${p =>
    p.$kind == 'decision' &&
    css`
      background: ${theme.colors.purple100};
      border-color: ${theme.colors.purple400};
    `}

  ${p =>
    p.$kind == 'fallback' &&
    css`
      background: ${theme.colors.gray150};
      border-style: dashed;
    `}

  ${p =>
    p.$kind == 'model' &&
    css`
      display: flex;
      align-items: center;
      gap: 10px;
    `}

  &:hover {
    border-color: ${theme.colors.gray550};
  }

  ${p =>
    p.$invalid &&
    css`
      border-color: ${theme.colors.red700};

      &:hover {
        border-color: ${theme.colors.red800};
      }
    `}

  ${p =>
    p.$selected &&
    css`
      border-color: ${p.$invalid ? theme.colors.red900 : theme.colors.blue900};
      box-shadow: 0 0 0 3px ${p.$invalid ? theme.colors.red300 : theme.colors.blue300};

      &:hover {
        border-color: ${p.$invalid ? theme.colors.red900 : theme.colors.blue900};
      }
    `}
`;

export let NodeEyebrow = styled.div<{ $tone?: 'purple' }>`
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 6px;
  color: ${p => (p.$tone == 'purple' ? theme.colors.purple900 : theme.colors.gray650)};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;

  svg {
    width: 13px;
    height: 13px;
  }
`;

export let NodeEyebrowEnd = styled.span`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  margin-left: auto;
  color: ${theme.colors.gray600};
  font-family: ${monoFont};
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
`;

export let NodeTitle = styled.div<{ $mono?: boolean }>`
  overflow: hidden;
  font-family: ${p => (p.$mono ? monoFont : 'inherit')};
  font-size: ${p => (p.$mono ? '12px' : 'inherit')};
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

export let NodeDim = styled.span`
  color: ${theme.colors.gray650};
  font-weight: 400;
`;

export let NodeMeta = styled.div`
  margin-top: 3px;
  overflow: hidden;
  color: ${theme.colors.gray650};
  font-size: 12px;
  white-space: nowrap;
  text-overflow: ellipsis;
`;

export let NodeCode = styled.div`
  max-height: calc(2.9em + 10px);
  margin-top: 7px;
  padding: 5px 7px;
  overflow: hidden;
  border-radius: 6px;
  background: ${theme.colors.gray200};
  color: ${theme.colors.gray800};
  font-family: ${monoFont};
  font-size: 11.5px;
  line-height: 1.45;
  word-break: break-word;
`;

export let Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 7px;
`;

let chipBorders = { purple: theme.colors.purple400, orange: theme.colors.orange400 };

export let Chip = styled.span<{ $tone?: 'purple' | 'orange' }>`
  padding: 2px 7px;
  border: 1px solid ${p => (p.$tone ? chipBorders[p.$tone] : theme.colors.gray400)};
  border-radius: 999px;
  background: ${p => (p.$tone == 'orange' ? theme.colors.orange100 : theme.colors.background)};
  color: ${p => (p.$tone == 'orange' ? theme.colors.orange900 : theme.colors.gray700)};
  font-size: 11px;
`;

export let IssueBadge = styled.span`
  position: absolute;
  top: -8px;
  right: -8px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: ${theme.colors.red900};
  color: ${theme.colors.white900};
  font-size: 11px;
  font-weight: 600;
`;

export let ModelText = styled.div`
  min-width: 0;
`;

export let Toolbar = styled.div`
  display: flex;
  gap: 6px;
`;

export let Pill = styled.span<{ $tone?: 'orange' }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border: 1px solid
    ${p => (p.$tone == 'orange' ? theme.colors.orange400 : theme.colors.gray400)};
  border-radius: 999px;
  background: ${p => (p.$tone == 'orange' ? theme.colors.orange200 : theme.colors.background)};
  color: ${p => (p.$tone == 'orange' ? theme.colors.orange900 : theme.colors.gray700)};
  font-size: 12px;
  font-weight: 500;

  svg {
    width: 14px;
    height: 14px;
    color: ${p => (p.$tone == 'orange' ? theme.colors.orange900 : theme.colors.gray550)};
  }
`;

export let Inspector = styled.aside`
  position: absolute;
  z-index: 10;
  top: 12px;
  right: 12px;
  bottom: 12px;
  width: 380px;
  overflow-y: auto;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 12px;
  background: ${theme.colors.background};
  box-shadow: ${theme.shadows.large};
`;

export let InspectorHead = styled.div`
  position: sticky;
  z-index: 1;
  top: 0;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 14px 12px 18px;
  border-bottom: 1px solid ${theme.colors.gray350};
  background: ${theme.colors.background};
`;

export let InspectorEyebrow = styled.div`
  color: ${theme.colors.gray650};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

export let InspectorTitle = styled.div<{ $mono?: boolean }>`
  margin-top: 2px;
  overflow: hidden;
  font-family: ${p => (p.$mono ? monoFont : 'inherit')};
  font-size: ${p => (p.$mono ? '13px' : '15px')};
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export let InspectorActions = styled.div`
  display: flex;
  flex-shrink: 0;
  gap: 2px;
`;

export let InspectorBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px 18px 20px;
`;

export let Note = styled.div`
  color: ${theme.colors.gray650};
  font-size: 12px;
  line-height: 1.5;
`;

export let Mono = styled.span`
  font-family: ${monoFont};
  font-size: 0.92em;
`;

export let SectionTitle = styled.div`
  padding-top: 4px;
  color: ${theme.colors.gray700};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

export let FieldLabel = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
  color: ${theme.colors.gray800};
  font-size: 13px;
  font-weight: 500;
`;

export let FieldHint = styled.span`
  color: ${theme.colors.gray600};
  font-size: 12px;
  font-weight: 400;
`;

export let Row = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;

  > * {
    flex: 1;
    min-width: 0;
  }
`;

export let Snippets = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
`;

export let Snippet = styled.button`
  padding: 3px 8px;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 999px;
  background: ${theme.colors.gray100};
  color: ${theme.colors.gray750};
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: ${theme.colors.gray550};
    background: ${theme.colors.gray200};
  }

  &:disabled {
    cursor: default;
    opacity: 0.6;
  }
`;

export let TargetRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 76px 38px 30px;
  align-items: center;
  gap: 6px;
`;

export let Share = styled.span`
  color: ${theme.colors.gray650};
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-align: right;
`;

export let Stack = styled.div<{ $gap?: number }>`
  display: flex;
  flex-direction: column;
  gap: ${p => p.$gap ?? 8}px;
`;

export let SubCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid ${theme.colors.gray350};
  border-radius: 10px;
  background: ${theme.colors.gray100};
`;

export let SubCardHead = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

export let RefButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid ${theme.colors.gray350};
  border-radius: 8px;
  background: ${theme.colors.background};
  color: ${theme.colors.foreground};
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${theme.colors.gray100};
  }

  svg {
    width: 16px;
    height: 16px;
    color: ${theme.colors.gray600};
  }
`;

export let KeyValues = styled.div`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 16px;
  font-size: 13px;

  > :nth-child(odd) {
    color: ${theme.colors.gray650};
  }
`;
