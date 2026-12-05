import { Organization } from '@metorial/db';
import { createEmail, createTemplate, Layout, Text } from '@metorial/module-email';
import React from 'react';
import { notificationClient } from './client';

export let sendOrganizationDeletionScheduledEmail = notificationClient.createTemplate(
  createTemplate({
    render: ({
      organization,
      scheduledFor
    }: {
      organization: Organization;
      scheduledFor: Date;
    }) => {
      let date = scheduledFor.toISOString().slice(0, 10);

      return createEmail({
        subject: `${organization.name} is scheduled for deletion`,
        preview: `Your organization ${organization.name} is scheduled for deletion on ${date}.`,
        content: (
          <Layout
            title={`${organization.name} is scheduled for deletion`}
            description={`Your organization ${organization.name} is scheduled for deletion on ${date}.`}
          >
            <Text>
              Until then, the organization is inactive. To restore it before it is deleted,
              contact support.
            </Text>
          </Layout>
        )
      });
    }
  })
);

export let sendOrganizationRestoredEmail = notificationClient.createTemplate(
  createTemplate({
    render: ({ organization }: { organization: Organization }) =>
      createEmail({
        subject: `${organization.name} has been restored`,
        preview: `Your organization ${organization.name} has been restored.`,
        content: (
          <Layout
            title={`${organization.name} has been restored`}
            description={`Your organization ${organization.name} has been restored and is active again. The scheduled deletion has been cancelled.`}
          >
            <Text>Please contact support if you have any questions about this change.</Text>
          </Layout>
        )
      })
  })
);
