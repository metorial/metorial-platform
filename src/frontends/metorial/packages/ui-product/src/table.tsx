import { theme } from '@metorial/ui';
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { styled } from 'styled-components';

let TableWrapper = styled.table`
  border-collapse: collapse;
  width: 100%;
`;

let TableHead = styled.thead`
  text-align: left;
`;

let TableBody = styled.tbody`
  font-size: 14px;
  padding: 0px;
`;

let TableRow = styled.tr`
  text-align: left;

  &:not(:last-child) {
    & > td {
      border-bottom: 1px solid ${theme.colors.gray300};
    }
  }
`;

let TableCell = styled.td`
  text-align: left;

  & > a {
    text-decoration: none;
    color: unset;
  }

  & > button {
    background: none;
    border: none;
    cursor: pointer;
    padding: 0;
    color: inherit;
    font: inherit;
    width: 100%;
  }
`;

let TableHeader = styled.th<{ $transparent?: boolean }>`
  /* background: ${({ $transparent }) => ($transparent ? 'transparent' : theme.colors.gray100)}; */
  border-bottom: 1px solid ${theme.colors.gray300};
  text-align: left;
`;

let Wrapper = styled.div`
  overflow-x: auto;
  position: relative;
`;

let CellInner = styled.div`
  min-height: 30px;
  display: flex;
  align-items: center;

  a:not(:has([data-ui-button])) {
    color: ${theme.colors.gray700};
    text-decoration: none;
    border-bottom: 1px dashed ${theme.colors.gray400};
    transition: all 0.2s ease-in-out;
    font-weight: 500;

    strong {
      font-weight: 700;
    }

    &:hover,
    &:focus {
      color: ${theme.colors.foreground};
      border-bottom: 1px dashed ${theme.colors.foreground};
    }
  }

  a:has([data-ui-button]) {
    text-decoration: none;
    border-bottom: none;
  }
`;

let HeaderText = styled.span`
  font-size: 12px;
  font-weight: 600;
  text-align: left;
`;

export type TableProps = {
  headers: React.ReactNode[];
  padding?: { sides: string };
  transparentHeader?: boolean;
  data: (
    React.ReactNode[] | { data: React.ReactNode[]; href?: string; onClick?: () => void }
  )[];
};

export let Table = ({ padding, headers, data, transparentHeader }: TableProps) => {
  let normalizedData = useMemo(
    () => (data ?? []).map(row => (Array.isArray(row) ? { data: row } : row)),
    [data]
  );

  return (
    <Wrapper>
      <TableWrapper>
        <TableHead>
          <TableRow>
            {headers.map((header, i) => {
              let isFirst = i === 0;
              let isLast = i === headers.length - 1;

              return (
                <TableHeader key={`header-${i}`} $transparent={transparentHeader}>
                  <CellInner
                    style={{
                      paddingLeft: isFirst ? padding?.sides : 10,
                      paddingRight: isLast ? padding?.sides : 10
                    }}
                  >
                    <HeaderText>{header}</HeaderText>
                  </CellInner>
                </TableHeader>
              );
            })}
          </TableRow>
        </TableHead>
        <TableBody>
          {normalizedData.map((row, i) => (
            <TableRow key={`row-${i}`}>
              {row.data.map((cell, j) => {
                let isFirst = j === 0;
                let isLast = j === row.data.length - 1;

                let inner = (
                  <CellInner
                    style={{
                      paddingLeft: isFirst ? padding?.sides : 10,
                      paddingRight: isLast ? padding?.sides : 10
                    }}
                  >
                    {cell}
                  </CellInner>
                );

                if (row.href) {
                  inner = <Link to={row.href}>{inner}</Link>;
                }

                if (row.onClick) {
                  inner = <button onClick={row.onClick}>{inner}</button>;
                }

                return <TableCell key={`cell-${i}-${j}`}>{inner}</TableCell>;
              })}
            </TableRow>
          ))}
        </TableBody>
      </TableWrapper>
    </Wrapper>
  );
};
