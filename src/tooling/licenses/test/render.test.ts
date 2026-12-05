import { expect, test } from 'bun:test';
import { renderHtml, renderMarkdown } from '../src/render';
import type { Dependency } from '../src/types';

let dependency = (name: string, holder: string): Dependency => ({
  ecosystem: 'npm',
  name,
  version: '1.0.0',
  production: true,
  declaredLicense: 'MIT',
  repository: `https://example.com/${name}`,
  files: [
    {
      name: 'LICENSE',
      kind: 'license',
      text: `Copyright (c) 2024 ${holder}\n\nPermission is hereby granted, free of charge.`
    },
    { name: 'NOTICE', kind: 'notice', text: `${name} notice` }
  ],
  resolved: true,
  sources: ['/repo/bun.lock']
});

test('prints each distinct license text once while keeping every copyright holder', () => {
  let markdown = renderMarkdown([dependency('a', 'Alice'), dependency('b', 'Bob')], 'Notices');

  expect(markdown.match(/### License text \d+/g)).toHaveLength(1);
  expect(markdown).toContain('Copyright (c) 2024 Alice');
  expect(markdown).toContain('Copyright (c) 2024 Bob');
  expect(markdown).toContain('a notice');
  expect(markdown).toContain('| MIT | 2 |');
});

test('escapes package data in HTML', () => {
  let html = renderHtml([dependency('<script>', 'Alice')], 'Notices');

  expect(html).not.toContain('<script>');
  expect(html).toContain('&lt;script&gt;');
});
