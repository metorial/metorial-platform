import { Skeleton, Text, theme, Title } from '@metorial/ui';
import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';

let Card = styled.section`
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  background: ${theme.colors.gray100};
  box-shadow: ${theme.shadows.small};
`;

let Header = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 10px 18px;
`;

let HeaderText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

let HeaderActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px 16px;
  margin-left: auto;

  & > * {
    flex: none;
    width: auto;
  }
`;

let Content = styled.div<{ $flush: boolean }>`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  margin: 0 -1px -1px -1px;
  padding: ${({ $flush }) => ($flush ? '0' : '12px 14px')};
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  background: ${theme.colors.background};
  overflow: hidden;
`;

export let GatewayGrid = styled.div<{ $columns?: string }>`
  display: grid;
  grid-template-columns: ${({ $columns }) => $columns ?? 'repeat(2, minmax(0, 1fr))'};
  gap: 16px;
  align-items: stretch;

  @media (max-width: 960px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export let GatewayStack = styled.div<{ $gap?: number }>`
  display: flex;
  flex-direction: column;
  gap: ${({ $gap }) => $gap ?? 20}px;
  min-width: 0;
`;

export let GatewayCard = ({
  title,
  description,
  actions,
  flush,
  children
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  flush?: boolean;
  children: React.ReactNode;
}) => (
  <Card>
    <Header>
      <HeaderText>
        <Title as="h2" size="2" weight="strong">
          {title}
        </Title>

        {description ? (
          <Text size="1" weight="strong" color="gray600">
            {description}
          </Text>
        ) : null}
      </HeaderText>

      {actions ? <HeaderActions>{actions}</HeaderActions> : null}
    </Header>

    <Content $flush={!!flush}>{children}</Content>
  </Card>
);

let Rows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

let Row = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  min-height: 36px;
  padding: 6px 10px;
  border-radius: 6px;
  overflow: hidden;
  color: inherit;
  text-decoration: none;
  font: inherit;
  text-align: left;
  border: none;
  background: none;
  width: 100%;

  &[href],
  &[type='button'] {
    cursor: pointer;
  }

  &[href]:hover,
  &[type='button']:hover {
    background: ${theme.colors.gray200};
  }
`;

let RowBar = styled.span<{ $ratio: number }>`
  position: absolute;
  inset: 0 auto 0 0;
  width: ${({ $ratio }) => Math.max(0.5, Math.min(1, $ratio) * 100)}%;
  background: ${theme.colors.blue300};
  border-radius: 6px;
  pointer-events: none;
`;

let RowContent = styled.span`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-width: 0;
`;

let RowLabel = styled.span`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  overflow: hidden;
`;

let RowValues = styled.span`
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-shrink: 0;
`;

let Empty = styled.div`
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  padding: 12px;
  text-align: center;
`;

export type GatewayBarListRow = {
  id: string;
  label: React.ReactNode;
  value: React.ReactNode;
  detail?: React.ReactNode;
  ratio: number;
  href?: string;
  onClick?: () => void;
};

export let GatewayCardEmpty = ({ children }: { children: React.ReactNode }) => (
  <Empty>
    <Text size="2" color="gray600">
      {children}
    </Text>
  </Empty>
);

export let GatewayBarList = ({
  rows,
  loading,
  error,
  emptyText = 'No requests in this range.'
}: {
  rows: GatewayBarListRow[];
  loading?: boolean;
  error?: React.ReactNode;
  emptyText?: React.ReactNode;
}) => {
  if (loading) {
    return (
      <Rows>
        {Array.from({ length: 4 }, (_, i) => (
          <Row key={i}>
            <Skeleton active>
              <Text size="2">Loading entry name</Text>
            </Skeleton>
          </Row>
        ))}
      </Rows>
    );
  }

  if (error) return <GatewayCardEmpty>{error}</GatewayCardEmpty>;
  if (!rows.length) return <GatewayCardEmpty>{emptyText}</GatewayCardEmpty>;

  return (
    <Rows>
      {rows.map(row => {
        let content = (
          <>
            <RowBar $ratio={row.ratio} />
            <RowContent>
              <RowLabel>{row.label}</RowLabel>
              <RowValues>
                {row.detail ? (
                  <Text as="span" size="1" color="gray600">
                    {row.detail}
                  </Text>
                ) : null}
                <Text as="span" size="2" weight="strong">
                  {row.value}
                </Text>
              </RowValues>
            </RowContent>
          </>
        );

        if (row.href) {
          return (
            <Row key={row.id} as={Link} to={row.href}>
              {content}
            </Row>
          );
        }

        if (row.onClick) {
          return (
            <Row key={row.id} as="button" type="button" onClick={row.onClick}>
              {content}
            </Row>
          );
        }

        return <Row key={row.id}>{content}</Row>;
      })}
    </Rows>
  );
};
