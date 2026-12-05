import { CodeBlock } from '@metorial/code';
import { Button, Dialog, InlineCopy, showModal, Text, theme } from '@metorial/ui';
import styled from 'styled-components';
import { TokenSecret } from '../common/tokenSecret';

export let drainSignatureHeader = 'metorial-signature';

let verifySample = `import crypto from 'node:crypto';

// header: the ${drainSignatureHeader} request header, e.g. "t=1732400000,v1=5f2b…"
// body: the raw request body as a string, before JSON parsing
export let verifyMetorialSignature = (header, body, secret) => {
  let parts = Object.fromEntries(header.split(',').map(part => part.split('=')));
  let expected = crypto
    .createHmac('sha256', secret)
    .update(\`\${parts.t}.\${body}\`)
    .digest('hex');

  let fresh = Math.abs(Date.now() / 1000 - Number(parts.t)) < 300;
  return (
    fresh &&
    expected.length == parts.v1?.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1))
  );
};`;

let CodeFrame = styled.div`
  position: relative;
  border: 1px solid ${theme.colors.gray400};
  border-radius: 8px;
  overflow: hidden;
  font-size: 12px;
`;

let CopyCorner = styled.div`
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 1;
`;

export let showSigningSecretDialog = (opts: {
  secret: string;
  drainName: string;
  rotated?: boolean;
}) => {
  showModal(({ dialogProps, close }) => (
    <Dialog.Wrapper {...dialogProps} width={640}>
      <Dialog.Title>{opts.rotated ? 'New Signing Secret' : 'Signing Secret'}</Dialog.Title>
      <Dialog.Description>
        {opts.rotated
          ? `${opts.drainName} now signs requests with this secret. `
          : `${opts.drainName} signs every request with this secret. `}
        Copy it now — you won't be able to see it again.
      </Dialog.Description>

      <TokenSecret secret={opts.secret} />

      <Text size="2" color="gray600" style={{ marginBottom: 10 }}>
        Each request carries a <code>{drainSignatureHeader}</code> header with a timestamp and
        an HMAC-SHA256 of the timestamp and raw body. Reject requests where it doesn't match.
      </Text>

      <CodeFrame>
        <CopyCorner>
          <InlineCopy value={verifySample} tooltip="Copy Code" />
        </CopyCorner>
        <CodeBlock code={verifySample} language="javascript" variant="seamless" />
      </CodeFrame>

      <Dialog.Actions>
        <Button type="button" size="2" onClick={close}>
          Done
        </Button>
      </Dialog.Actions>
    </Dialog.Wrapper>
  ));
};
