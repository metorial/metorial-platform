import { describe, expect, it, vi } from 'vitest';

vi.mock('@metorial/multi-region', () => ({ deploymentIdentifier: 'us1' }));

let { notificationBlocks } = await import('../src/lib/blocks');

describe('notificationBlocks', () => {
  it('renders title, markdown message, buttons and footer', () => {
    let blocks = notificationBlocks({
      title: 'Usage <alert>',
      message: 'You used **80%** of your quota.',
      actions: [{ text: 'View usage', url: 'https://app.test/usage', primary: true }],
      footer: 'Metorial · Acme'
    });

    expect(blocks.map(block => block.type)).toEqual([
      'section',
      'markdown',
      'actions',
      'context'
    ]);
    expect((blocks[0] as any).text.text).toBe('*Usage &lt;alert&gt;*');
    expect((blocks[1] as any).text).toBe('You used **80%** of your quota.');

    let button = (blocks[2] as any).elements[0];
    expect(button.url).toBe('https://app.test/usage');
    expect(button.style).toBe('primary');
  });

  it('omits empty message and actions', () => {
    let blocks = notificationBlocks({ title: 'Hello', message: '  ' });

    expect(blocks.map(block => block.type)).toEqual(['section']);
  });

  it('caps the number of buttons', () => {
    let blocks = notificationBlocks({
      title: 'Hello',
      message: 'x',
      actions: Array.from({ length: 8 }, (_, i) => ({
        text: `Action ${i}`,
        url: `https://app.test/${i}`
      }))
    });

    expect((blocks[2] as any).elements).toHaveLength(5);
  });
});
