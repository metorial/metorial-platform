import { PageHeaderSection } from '@metorial/layout';
import React from 'react';

export type DetailsSettingsLayoutProps = {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
};

export let DetailsSettingsLayout = ({
  title = 'Settings',
  description,
  actions,
  children
}: DetailsSettingsLayoutProps) => (
  <PageHeaderSection title={title} description={description} actions={actions} size="5">
    {children}
  </PageHeaderSection>
);
