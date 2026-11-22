import { CodeBlock } from '@metorial/code';
import { theme } from '@metorial/ui';
import styled from 'styled-components';

export type MetaChipTone = 'default' | 'added' | 'removed' | 'warning' | 'danger';

let toneColor = (tone: MetaChipTone | undefined) =>
  tone == 'added'
    ? theme.colors.green900
    : tone == 'removed' || tone == 'danger'
      ? theme.colors.red900
      : tone == 'warning'
        ? theme.colors.orange800
        : null;

export let MetaChip = styled.span<{ 'data-tone'?: MetaChipTone }>`
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  color: ${p => toneColor(p['data-tone']) ?? theme.colors.gray700};
  background: ${p => {
    let color = toneColor(p['data-tone']);
    return color ? `color-mix(in srgb, ${color} 9%, white)` : theme.colors.gray250;
  }};
`;

export let formatStructuredValue = (value: unknown) => {
  if (value === undefined) return '';
  if (typeof value == 'string') return value;
  return JSON.stringify(value, null, 2);
};

export let JsonBlock = (p: {
  value: unknown;
  language?: string;
  lineNumbers?: boolean;
  variant?: 'bordered' | 'seamless';
}) => {
  if (p.value === undefined) return null;

  return (
    <CodeBlock
      lineNumbers={p.lineNumbers ?? false}
      language={p.language ?? 'json'}
      variant={p.variant ?? 'bordered'}
      code={formatStructuredValue(p.value)}
    />
  );
};

let codeLanguages: [string[], string][] = [
  [['.tsx'], 'tsx'],
  [['.ts'], 'typescript'],
  [['.jsx'], 'jsx'],
  [['.js', '.mjs', '.cjs'], 'javascript'],
  [['.json'], 'json'],
  [['.md', '.mdx'], 'markdown'],
  [['.sh'], 'bash'],
  [['.yml', '.yaml'], 'yaml'],
  [['.html'], 'html'],
  [['.css'], 'css'],
  [['.sql'], 'sql'],
  [['.py'], 'python']
];

export let getCodeLanguage = (path?: string) => {
  if (!path) return 'text';
  let normalized = path.toLowerCase();

  return (
    codeLanguages.find(([extensions]) =>
      extensions.some(extension => normalized.endsWith(extension))
    )?.[1] ?? 'text'
  );
};
