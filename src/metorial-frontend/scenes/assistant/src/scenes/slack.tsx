import { renderWithLoader } from '@metorial/data-hooks';
import { PageHeader } from '@metorial/layout';
import {
  useSlackLinks,
  useSlackStatus,
  useSlackInstallations,
  useCompleteSlackLink,
  useCurrentInstance,
  useCurrentOrganization,
  useDeleteSlackLink,
  useStartSlackLink,
  useUpdateSlackLink,
  type SlackLink
} from '@metorial/state';
import { Button, Callout, confirm, Spacer, Switch, Text, theme } from '@metorial/ui';
import { Box } from '@metorial/ui-product';
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';

let Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 24px;
  max-width: 800px;
  margin: 0 auto;
  padding: 50px 20px 40px 20px;
`;

let Rows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

let Row = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: ${theme.colors.gray200};
  border: 1px solid ${theme.colors.gray400};
  border-radius: 10px;
`;

let RowHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

let RowTitle = styled.p`
  font-size: 15px;
  font-weight: 600;
`;

let errorMessages: Record<string, string> = {
  expired: 'The Slack sign-in expired. Connect Slack again.',
  access_denied: 'Slack sign-in was cancelled.',
  cancelled: 'Slack sign-in was cancelled.'
};

let goToSlack = (url: string) => window.location.assign(url);

let LinkRow = ({ instanceId, link }: { instanceId: string; link: SlackLink }) => {
  let updateLink = useUpdateSlackLink();
  let deleteLink = useDeleteSlackLink();

  return (
    <Row>
      <RowHeader>
        <div>
          <RowTitle>{link.slackTeam.name}</RowTitle>
          <Text size="2" color="gray600">
            {[link.slackUser.name, link.slackUser.email].filter(Boolean).join(' · ') ||
              link.slackUser.id}
          </Text>
        </div>

        <Button
          size="2"
          variant="outline"
          color="red"
          loading={deleteLink.isLoading}
          success={deleteLink.isSuccess}
          onClick={() =>
            confirm({
              title: 'Disconnect Slack Account',
              description: `The Metorial assistant will stop answering ${link.slackUser.name ?? 'this account'} in ${link.slackTeam.name}.`,
              confirmText: 'Disconnect',
              onConfirm: () =>
                void deleteLink.mutate({ instanceId, slackLinkId: link.id })
            })
          }
        >
          Disconnect
        </Button>
      </RowHeader>

      <Switch
        label="Assistant: answer follow-ups without a mention"
        description="In threads where you mentioned the Metorial assistant, it can answer later messages that are clearly meant for it."
        checked={link.assistant.implicitFollowUps}
        disabled={updateLink.isLoading}
        onCheckedChange={implicitFollowUps =>
          void updateLink.mutate({
            instanceId,
            slackLinkId: link.id,
            assistant: { implicitFollowUps }
          })
        }
      />

      <updateLink.RenderError />
      <deleteLink.RenderError />
    </Row>
  );
};

let useSlackCallback = (instanceId: string | undefined) => {
  let [params, setParams] = useSearchParams();
  let completeLink = useCompleteSlackLink();
  let handledRef = useRef<string | null>(null);

  let code = params.get('code');
  let state = params.get('state');
  let error = params.get('error');
  let hint = params.get('hint');

  useEffect(() => {
    if (!instanceId || !code || !state || handledRef.current == state) return;
    handledRef.current = state;

    completeLink.mutate({ instanceId, code, state }).then(() => {
      setParams(
        current => {
          current.delete('code');
          current.delete('state');
          current.delete('instance_id');
          return current;
        },
        { replace: true }
      );
    });
  }, [instanceId, code, state]);

  return {
    completeLink,
    hint,
    errorMessage: error ? (errorMessages[error] ?? `Slack sign-in failed (${error}).`) : null
  };
};

export let SlackScene = () => {
  let organization = useCurrentOrganization();
  let instance = useCurrentInstance();
  let organizationId = organization.data?.id;
  let instanceId = instance.data?.id;

  let status = useSlackStatus(organizationId, instanceId);
  let workspaces = useSlackInstallations(organizationId, instanceId);
  let links = useSlackLinks(organizationId, instanceId);
  let startLink = useStartSlackLink();
  let { completeLink, hint, errorMessage } = useSlackCallback(instanceId);

  let connect = async (connectHint?: string) => {
    if (!instanceId) return;

    let [res] = await startLink.mutate({ instanceId, hint: connectHint });
    if (res) goToSlack(res.url);
  };

  return (
    <Page>
      <PageHeader
        title="Slack"
        description="Connect your Slack account to Metorial. The Metorial assistant is the first capability: message it in Slack and it acts as you, with the same access you have here."
      />

      {renderWithLoader({ status, workspaces, links })(({ status, workspaces, links }) => {
        if (!status.data.configured) {
          return (
            <Callout color="gray">
              <Text size="2">Slack isn't set up for this Metorial installation.</Text>
            </Callout>
          );
        }

        let canConnect = workspaces.data.items.length > 0;

        return (
          <>
            {errorMessage && (
              <Callout color="orange">
                <Text size="2">{errorMessage}</Text>
              </Callout>
            )}

            {completeLink.isSuccessPermanent && (
              <Callout color="green">
                <Text size="2">
                  Slack is connected. Send the Metorial assistant a direct message to get started.
                </Text>
              </Callout>
            )}

            <completeLink.RenderError />

            {!canConnect && (
              <Callout color="gray">
                <Text size="2">
                  Your organization hasn't added Slack to Metorial yet. Ask an
                  organization admin to install it.
                </Text>
              </Callout>
            )}

            {canConnect && hint && (
              <Box
                title="Finish Connecting Slack"
                description="Sign in with the Slack account that messaged the Metorial assistant."
              >
                <Button
                  size="2"
                  loading={startLink.isLoading}
                  onClick={() => void connect(hint)}
                >
                  Connect Slack
                </Button>
              </Box>
            )}

            <Box
              title="Connected Accounts"
              description={`Workspaces: ${
                workspaces.data.items.map(workspace => workspace.slackTeam.name).join(', ') ||
                'none'
              }`}
              rightActions={
                canConnect ? (
                  <Button
                    size="2"
                    variant="outline"
                    loading={startLink.isLoading}
                    disabled={completeLink.isLoading}
                    onClick={() => void connect()}
                  >
                    Connect Slack
                  </Button>
                ) : undefined
              }
            >
              {links.data.items.length ? (
                <Rows>
                  {links.data.items.map(link => (
                    <LinkRow key={link.id} instanceId={instanceId!} link={link} />
                  ))}
                </Rows>
              ) : (
                <Text size="2" color="gray600">
                  No Slack accounts are connected yet.
                </Text>
              )}

              <Spacer size={8} />
              <startLink.RenderError />
            </Box>
          </>
        );
      })}
    </Page>
  );
};
