import { Text, theme } from '@metorial/ui';
import styled from 'styled-components';

export let FileList = styled.div`
  display: flex;
  flex-direction: column;
`;

export let FileRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid ${theme.colors.gray400};

  &:last-child {
    border-bottom: none;
  }
`;

export let FileInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

export let FilePath = styled.p`
  font-size: 13px;
  font-weight: 600;
  color: ${theme.colors.foreground};
  overflow-wrap: anywhere;
`;

export let FileMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;

export let FileActions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
`;

export let FileToolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
`;

export let FileSection = styled.section`
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 24px;
`;

export let FileSectionTitle = styled.h3`
  font-size: 14px;
  font-weight: 600;
  color: ${theme.colors.foreground};
`;

export let FileSectionDescription = styled(Text).attrs({ size: '1' })`
  color: ${theme.colors.gray700};
`;
