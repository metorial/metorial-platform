import { theme } from '@metorial/ui';
import React from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import styled from 'styled-components';

let Wrapper = styled.div`
  font-size: 14px;
  line-height: 1.6;
  color: ${theme.colors.foreground};
  overflow-wrap: anywhere;

  p {
    margin: 0 0 10px;
  }

  & > :last-child {
    margin-bottom: 0;
  }

  ul,
  ol {
    padding-left: 18px;
    margin: 0 0 10px;
  }

  li + li {
    margin-top: 4px;
  }

  ul li {
    list-style-type: disc;
  }

  ol li {
    list-style-type: decimal;
  }

  h1,
  h2,
  h3,
  h4 {
    margin: 14px 0 8px;
    font-size: 15px;
    font-weight: 600;
  }

  blockquote {
    margin: 0 0 10px;
    padding: 8px 12px;
    border-left: 3px solid ${theme.colors.gray400};
    color: ${theme.colors.gray700};
  }

  a {
    color: ${theme.colors.blue900};
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  code {
    font-family: 'JetBrains Mono', 'Source Code Pro', ui-monospace, Menlo, monospace;
    font-size: 0.9em;
    background: ${theme.colors.gray200};
    padding: 1px 5px;
    border-radius: 5px;
  }

  pre {
    margin: 0 0 10px;
    padding: 12px 14px;
    overflow-x: auto;
    border: 1px solid ${theme.colors.gray300};
    border-radius: 10px;
    background: ${theme.colors.gray100};
    line-height: 1.55;
  }

  pre code {
    display: block;
    background: transparent;
    padding: 0;
    border-radius: 0;
  }

  table {
    width: 100%;
    margin: 0 0 10px;
    border-collapse: collapse;
    font-size: 13px;
  }

  th,
  td {
    padding: 6px 10px;
    text-align: left;
    border: 1px solid ${theme.colors.gray300};
  }

  th {
    background: ${theme.colors.gray100};
    font-weight: 600;
  }
`;

let Cursor = styled.span`
  display: inline-block;
  width: 7px;
  height: 15px;
  margin-left: 2px;
  vertical-align: text-bottom;
  border-radius: 2px;
  background: ${theme.colors.gray700};
  animation: playground-cursor 1s steps(2, start) infinite;

  @keyframes playground-cursor {
    to {
      visibility: hidden;
    }
  }
`;

let components: Components = {
  a: ({ children, ...props }) => (
    <a {...props} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  )
};

let remarkPlugins = [remarkGfm];

export let MessageMarkdown = ({ text, streaming }: { text: string; streaming?: boolean }) => (
  <Wrapper>
    <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
      {text}
    </ReactMarkdown>
    {streaming && <Cursor aria-hidden />}
  </Wrapper>
);
