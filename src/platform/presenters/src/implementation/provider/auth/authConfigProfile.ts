import { v } from '@lowerdeck/validation';
import type { ProviderAuthConfig } from '@metorial-subspace/db';

export let presentProviderAuthConfigProfile = (
  authConfig: Pick<
    ProviderAuthConfig,
    'profileStatus' | 'profileUid' | 'profileEmail' | 'profileName' | 'profileImageUrl'
  >
) => ({
  status: authConfig.profileStatus,
  uid: authConfig.profileUid,
  email: authConfig.profileEmail,
  name: authConfig.profileName,
  image_url: authConfig.profileImageUrl
});

export let providerAuthConfigProfileSchema = v.object(
  {
    status: v.nullable(
      v.enumOf(['pending', 'resolved', 'unsupported', 'failed'], {
        description:
          '`pending` while the account is still being looked up. `unsupported` when the provider exposes no account details, as with API keys. `null` until the account has been checked.'
      })
    ),
    uid: v.nullable(
      v.string({
        description:
          'Stable ID of the external account at the provider. Stays the same when the email or name changes.',
        examples: ['1234567']
      })
    ),
    email: v.nullable(
      v.string({
        description: 'Email address of the external account, if the provider shares it.',
        examples: ['alex@company.com']
      })
    ),
    name: v.nullable(
      v.string({
        description: 'Display name of the external account, if the provider shares it.',
        examples: ['Alex Smith']
      })
    ),
    image_url: v.nullable(
      v.string({
        description: 'Avatar image URL of the external account, if the provider shares it.'
      })
    )
  },
  { description: 'External account the credentials belong to.' }
);
