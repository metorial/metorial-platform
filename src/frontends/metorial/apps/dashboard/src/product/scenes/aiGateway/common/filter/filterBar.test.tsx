// @vitest-environment jsdom

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GatewayFilterBar } from './filterBar';
import type { GatewayUsageFilter } from './types';

let toolbar = vi.hoisted(() => ({ props: null as any }));

vi.mock('@metorial/ui-product', () => ({
  FilterToolbar: (props: any) => {
    toolbar.props = props;
    return null;
  }
}));

vi.mock('@metorial/state', () => ({ useCurrentInstance: () => ({ data: { id: 'instance' } }) }));

vi.mock('../../../entityFilters', () => ({ defineEntityFilter: (filter: any) => filter }));

vi.mock('../entityOptions', () => ({
  filterGatewayOptions: (items: any[]) => items,
  useGatewayConnectionOptions: () => ({ items: [], isLoading: false }),
  useGatewayConsumerOptions: () => ({ items: [], isLoading: false }),
  useGatewayModelOptions: () => ({ items: [], isLoading: false }),
  useGatewayProviderOptions: () => ({ items: [], isLoading: false }),
  useGatewayRuleOptions: () => ({ items: [], isLoading: false }),
  useGatewayTokenOptions: () => ({ items: [], isLoading: false }),
  useGatewayVirtualModelOptions: () => ({ items: [], isLoading: false })
}));

let root: Root;
let container: HTMLElement;

let render = (value: GatewayUsageFilter, onChange: (v: GatewayUsageFilter) => void) =>
  act(() => {
    root.render(
      <GatewayFilterBar value={value} onChange={onChange} fields={['status', 'source']} />
    );
  });

let shown = () => toolbar.props.filterState[0].map((s: any) => [s.id, s.value]);

let selectStatus = (id: string) =>
  act(() => {
    toolbar.props.filterState[1]((prev: any[]) => [
      ...prev,
      { id: 'status', fields: ['status'], type: 'select', operation: 'eq', value: [id] }
    ]);
  });

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
});

describe('GatewayFilterBar optimistic state', () => {
  it('keeps a selected filter before the value prop catches up', () => {
    let onChange = vi.fn();
    render({}, onChange);
    expect(shown()).toEqual([]);

    selectStatus('failed');
    expect(onChange).toHaveBeenCalledWith({ status: ['failed'] });
    expect(shown()).toEqual([['status', ['failed']]]);
  });

  it('settles on the value once the parent applies it', () => {
    let onChange = vi.fn();
    render({}, onChange);
    selectStatus('failed');

    render({ status: ['failed'] }, onChange);
    expect(shown()).toEqual([['status', ['failed']]]);
  });

  it('drops the optimistic state when the value changes externally', () => {
    let onChange = vi.fn();
    render({}, onChange);
    selectStatus('failed');

    render({ source: ['api'] }, onChange);
    expect(shown()).toEqual([['source', ['api']]]);
  });
});
