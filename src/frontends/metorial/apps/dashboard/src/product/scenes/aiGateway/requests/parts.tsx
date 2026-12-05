import { Text, theme } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';

export let Mono = styled.span`
  font-family: 'JetBrains Mono', 'SFMono-Regular', Menlo, monospace;
  font-size: 12px;
  overflow-wrap: anywhere;
`;

export let Muted = ({ children }: { children: React.ReactNode }) => (
  <Text as="span" size="2" color="gray600">
    {children}
  </Text>
);

let TimelineList = styled.ol`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 0;
  padding: 0 0 0 22px;
  list-style: none;

  &::before {
    content: '';
    position: absolute;
    top: 6px;
    bottom: 6px;
    left: 5px;
    width: 1px;
    background: ${theme.colors.gray400};
  }
`;

let TimelineEntry = styled.li`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

let Dot = styled.span<{ $color: string }>`
  position: absolute;
  top: 5px;
  left: -21px;
  width: 9px;
  height: 9px;
  border-radius: 999px;
  border: 2px solid ${theme.colors.background};
  background: ${({ $color }) => $color};
  box-shadow: 0 0 0 1px ${({ $color }) => $color};
`;

let EntryHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  min-width: 0;
`;

export type TimelineTone = 'green' | 'red' | 'orange' | 'gray' | 'blue';

let toneColors: Record<TimelineTone, string> = {
  green: theme.colors.green900,
  red: theme.colors.red700,
  orange: theme.colors.orange900,
  gray: theme.colors.gray500,
  blue: theme.colors.blue900
};

export let Timeline = ({ children }: { children: React.ReactNode }) => (
  <TimelineList>{children}</TimelineList>
);

export let TimelineItem = ({
  tone,
  title,
  meta,
  children
}: {
  tone: TimelineTone;
  title: React.ReactNode;
  meta?: React.ReactNode;
  children?: React.ReactNode;
}) => (
  <TimelineEntry>
    <Dot $color={toneColors[tone]} />
    <EntryHeader>
      {title}
      {meta}
    </EntryHeader>
    {children}
  </TimelineEntry>
);

export let InsetPanel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 8px;
  background: ${theme.colors.gray100};
`;

let SectionRoot = styled.section<{ $plain: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding-top: ${p => (p.$plain ? '0' : '16px')};
  border-top: ${p => (p.$plain ? 'none' : `1px solid ${theme.colors.gray300}`)};
`;

let SectionHeader = styled.header`
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 26px;

  h2 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: ${theme.colors.foreground};
  }
`;

let SectionAside = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
  font-size: 12px;
  color: ${theme.colors.gray600};
  white-space: nowrap;
`;

export let RequestSection = ({
  title,
  aside,
  plain = false,
  children
}: {
  title: string;
  aside?: React.ReactNode;
  plain?: boolean;
  children?: React.ReactNode;
}) => (
  <SectionRoot $plain={plain}>
    <SectionHeader>
      <h2>{title}</h2>
      {aside ? <SectionAside>{aside}</SectionAside> : null}
    </SectionHeader>
    {children}
  </SectionRoot>
);
