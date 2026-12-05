import { theme } from '@metorial/ui';
import { RiArrowUpDownLine, RiCheckLine } from '@remixicon/react';
import React, { useState } from 'react';
import { styled } from 'styled-components';
import { FilterPopover } from './popover';
import { FilterBarAction } from './searchBar';

export type FilterSortOption = {
  id: string;
  label: string;
};

export type FilterSort = {
  options: FilterSortOption[];
  value: string;
  defaultValue: string;
  onChange: (value: string) => void;
};

let Header = styled('header')`
  padding: 12px 14px 6px;
  font-size: 12px;
  font-weight: 600;
  color: ${theme.colors.gray700};
`;

let List = styled('div')`
  display: flex;
  flex-direction: column;
  padding: 0 4px 6px;
`;

let Option = styled('button')<{ $selected: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 34px;
  padding: 0 10px;
  border: none;
  border-radius: 7px;
  background: transparent;
  font: inherit;
  font-size: 13px;
  font-weight: ${p => (p.$selected ? 600 : 400)};
  color: ${theme.colors.gray900};
  text-align: left;
  cursor: pointer;
  transition: background 0.12s ease;

  &:hover {
    background: ${theme.colors.gray200};
  }

  &:focus-visible {
    outline: 2px solid ${theme.colors.blue800};
    outline-offset: -2px;
  }
`;

export let FilterSortButton = ({ sort }: { sort: FilterSort }) => {
  let [open, setOpen] = useState(false);
  let current = sort.options.find(option => option.id == sort.value);
  let label = current ? `Sort by ${current.label}` : 'Sort';

  return (
    <FilterPopover
      open={open}
      onOpenChange={setOpen}
      align="end"
      width={200}
      label="Sort"
      trigger={
        <FilterBarAction
          label={label}
          icon={<RiArrowUpDownLine size={16} />}
          active={open || sort.value != sort.defaultValue}
        />
      }
    >
      <Header>Sort By</Header>

      <List role="radiogroup" aria-label="Sort by">
        {sort.options.map(option => {
          let selected = option.id == sort.value;

          return (
            <Option
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              $selected={selected}
              onClick={() => {
                sort.onChange(option.id);
                setOpen(false);
              }}
            >
              {option.label}
              {selected && <RiCheckLine size={16} />}
            </Option>
          );
        })}
      </List>
    </FilterPopover>
  );
};
