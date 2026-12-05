import { setSentry } from '@lowerdeck/sentry';
import { initTelemetry } from '@lowerdeck/telemetry';
import * as Sentry from '@sentry/bun';

declare global {
  // eslint-disable-next-line no-var
  var sentryInitialized: boolean | undefined;
}

initTelemetry({
  serviceName: 'mte-telemetry-export',
  allowRootSpans: false
});

if (
  process.env.METORIAL_ENV !== 'development' &&
  !global.sentryInitialized &&
  process.env.SENTRY_DSN
) {
  global.sentryInitialized = true;

  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.METORIAL_ENV,
    ignoreErrors: ['The client is closed']
  });

  setSentry(Sentry as any);

  console.log('Sentry initialized for Bun');
}
