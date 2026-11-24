import { useForm } from '@metorial/data-hooks';
import { Input, Spacer, Text, theme } from '@metorial/ui';
import { RiLockLine } from '@remixicon/react';
import React, { useMemo } from 'react';
import styled from 'styled-components';
import {
  getInitialFieldValues,
  getProviderFieldErrors,
  getProviderFields,
  type ProviderFieldValues
} from './providerFields';

let LockNote = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: ${theme.colors.gray100};
  color: ${theme.colors.gray700};
`;

export let credentialsLockNote =
  'Encrypted and never shown again. We check it right away. Name, priority, zero data retention and pricing can be set on the connection afterwards.';

export let CredentialsLockNote = ({ children }: { children?: React.ReactNode }) => (
  <LockNote>
    <RiLockLine size={14} style={{ marginTop: 2, flexShrink: 0 }} />
    <Text size="1" color="gray700">
      {children ?? credentialsLockNote}
    </Text>
  </LockNote>
);

export let useCredentialsForm = (opts: {
  providerSlug: string;
  config?: Record<string, unknown>;
  secretsOptional?: boolean;
  onSubmit: (values: ProviderFieldValues) => Promise<unknown>;
}) => {
  let fields = useMemo(() => getProviderFields(opts.providerSlug), [opts.providerSlug]);
  let initialValues = useMemo(
    () => getInitialFieldValues(fields, opts.config),
    [fields, JSON.stringify(opts.config ?? {})]
  );

  let form = useForm<ProviderFieldValues, {}>({
    initialValues,
    updateInitialValues: true,
    validate: values =>
      getProviderFieldErrors(fields, values, { secretsOptional: opts.secretsOptional }),
    onSubmit: opts.onSubmit
  });

  return { form, fields };
};

export let CredentialInputs = ({
  form,
  fields,
  secretPlaceholder
}: ReturnType<typeof useCredentialsForm> & { secretPlaceholder?: string }) => (
  <>
    {fields.map((field, index) => (
      <React.Fragment key={field.key}>
        {index > 0 && <Spacer size={12} />}

        <Input
          label={field.label}
          description={field.description}
          placeholder={
            field.secret ? (secretPlaceholder ?? field.placeholder) : field.placeholder
          }
          type={field.secret ? 'password' : 'text'}
          autoComplete="off"
          spellCheck={false}
          {...form.getFieldProps(field.key)}
        />
        <form.RenderError field={field.key} />
      </React.Fragment>
    ))}
  </>
);
