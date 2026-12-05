import { Button, Text } from '@metorial/ui';
import React from 'react';
import styled from 'styled-components';

let Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 20px;
`;

export let SaveChangesButton = ({
  dirty,
  canSave = true,
  saving,
  saved,
  onSave,
  label = 'Save Changes',
  hint,
  error
}: {
  dirty: boolean;
  canSave?: boolean;
  saving?: boolean;
  saved?: boolean;
  onSave: () => void;
  label?: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
}) => {
  return (
    <Footer>
      {error}
      {dirty && hint ? (
        <Text size="2" color="gray600">
          {hint}
        </Text>
      ) : null}
      <Button
        type="button"
        size="2"
        disabled={!dirty || !canSave}
        loading={saving}
        success={saved && !dirty}
        onClick={onSave}
      >
        {label}
      </Button>
    </Footer>
  );
};
