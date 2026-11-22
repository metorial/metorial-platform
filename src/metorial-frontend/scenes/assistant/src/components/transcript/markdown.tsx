import { theme } from '@metorial/ui';
import 'katex/dist/katex.min.css';
import React from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import styled, { css, keyframes } from 'styled-components';
import { monoFont } from '../primitives';

let blink = keyframes`
  50% { opacity: 0; }
`;

let MarkdownRoot = styled.div<{ $interim?: boolean; $streaming?: boolean }>`
  font-size: ${p => (p.$interim ? 13.5 : 14)}px;
  line-height: 1.65;
  color: ${p => (p.$interim ? theme.colors.gray700 : theme.colors.foreground)};
  overflow-wrap: anywhere;
  min-width: 0;

  p {
    margin: 0 0 10px;
  }

  & > :last-child {
    margin-bottom: 0;
  }

  h1,
  h2,
  h3,
  h4 {
    font-size: 14.5px;
    font-weight: 600;
    margin: 16px 0 6px;
  }

  h1:first-child,
  h2:first-child,
  h3:first-child,
  h4:first-child {
    margin-top: 0;
  }

  ul,
  ol {
    margin: 0 0 10px;
    padding-left: 20px;
  }

  ul li {
    list-style-type: disc;
  }

  ol li {
    list-style-type: decimal;
  }

  li + li {
    margin-top: 3px;
  }

  code {
    font-family: ${monoFont};
    font-size: 0.86em;
    background: rgba(0, 0, 0, 0.05);
    padding: 1px 5px;
    border-radius: 5px;
  }

  pre {
    margin: 0 0 10px;
    padding: 12px 14px;
    border: 1px solid ${theme.colors.gray300};
    border-radius: 10px;
    background: ${theme.colors.gray100};
    overflow: auto;
  }

  pre code {
    background: none;
    padding: 0;
    font-size: 12px;
    line-height: 1.6;
  }

  blockquote {
    margin: 0 0 10px;
    padding: 2px 0 2px 12px;
    border-left: 2px solid ${theme.colors.gray400};
    color: ${theme.colors.gray700};
  }

  a {
    color: inherit;
    text-decoration: underline;
    text-decoration-color: ${theme.colors.gray500};
    text-underline-offset: 2px;
  }

  img {
    display: block;
    max-width: 100%;
    height: auto;
  }

  .katex-display {
    overflow-x: auto;
    overflow-y: hidden;
    padding: 4px 0;
  }

  ${p =>
    p.$streaming &&
    css`
      & > :last-child::after {
        content: '';
        display: inline-block;
        width: 7px;
        height: 15px;
        background: ${theme.colors.gray800};
        border-radius: 1px;
        vertical-align: -2px;
        margin-left: 2px;
        animation: ${blink} 1s steps(1) infinite;
      }
    `}
`;

let TableScroll = styled.div`
  overflow-x: auto;
  margin: 0 0 10px;
  border: 1px solid ${theme.colors.gray300};
  border-radius: 10px;
`;

let Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  line-height: 1.5;

  th {
    padding: 8px 12px;
    text-align: left;
    font-weight: 600;
    background: ${theme.colors.gray100};
  }

  td {
    padding: 8px 12px;
    vertical-align: top;
    border-top: 1px solid ${theme.colors.gray300};
  }
`;

let components: Components = {
  a: ({ children, ...props }) => (
    <a {...props} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  ),
  table: ({ children, ...props }) => (
    <TableScroll>
      <Table {...props}>{children}</Table>
    </TableScroll>
  )
};

let remarkPlugins = [remarkGfm, remarkMath];
let rehypePlugins = [rehypeKatex];

let revealIntervalMs = 28;

let useStreamedReveal = (text: string, enabled: boolean) => {
  let [visible, setVisible] = React.useState(enabled ? '' : text);
  let visibleRef = React.useRef(visible);
  let targetRef = React.useRef(text);
  targetRef.current = text;

  React.useEffect(() => {
    if (!enabled) {
      visibleRef.current = text;
      setVisible(text);
      return;
    }

    if (!text.startsWith(visibleRef.current)) {
      visibleRef.current = text;
      setVisible(text);
      return;
    }

    let timeout: number | undefined;

    let step = () => {
      let target = targetRef.current;
      let current = visibleRef.current;
      if (current == target) return;

      let next =
        target.slice(current.length).match(/^\s*\S+\s*/)?.[0] ?? target.slice(current.length);
      visibleRef.current = current + next;
      setVisible(visibleRef.current);
      timeout = window.setTimeout(step, revealIntervalMs);
    };

    timeout = window.setTimeout(step, revealIntervalMs);
    return () => window.clearTimeout(timeout);
  }, [enabled, text]);

  return enabled ? visible : text;
};

export let Markdown = (p: { text: string; interim?: boolean; streaming?: boolean }) => {
  let text = useStreamedReveal(p.text, !!p.streaming);

  return (
    <MarkdownRoot $interim={p.interim} $streaming={p.streaming}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={components}
      >
        {text}
      </ReactMarkdown>
    </MarkdownRoot>
  );
};
