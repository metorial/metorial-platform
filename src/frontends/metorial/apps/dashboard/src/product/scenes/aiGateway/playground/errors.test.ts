import { describe, expect, it } from 'vitest';
import { describeGatewayError } from './errors';

let body = (code: string, message = 'Message') => ({
  error: { message, type: 'invalid_request_error', param: null, code }
});

describe('describeGatewayError', () => {
  it('names the limit that was hit', () => {
    expect(
      describeGatewayError({ status: 429, body: body('spend_limit_exceeded', 'Over $5.') })
    ).toMatchObject({ kind: 'limit', title: 'Spend Limit Reached', message: 'Over $5.' });
    expect(
      describeGatewayError({ status: 429, body: body('rate_limit_exceeded') }).title
    ).toBe('Rate Limit Reached');
    expect(
      describeGatewayError({ status: 429, body: body('plan_limit_exceeded') }).title
    ).toBe('Plan Limit Reached');
  });

  it('reports guardrail blocks', () => {
    expect(
      describeGatewayError({ status: 400, body: body('guardrail_blocked') })
    ).toMatchObject({
      kind: 'guardrail',
      title: 'Blocked by Guardrails'
    });
  });

  it('treats 401 as an expired session', () => {
    expect(describeGatewayError({ status: 401, body: body('invalid_token') }).kind).toBe(
      'auth'
    );
  });

  it('classifies upstream failures', () => {
    expect(describeGatewayError({ status: 502, body: body('upstream_error') }).kind).toBe(
      'upstream'
    );
  });

  it('keeps code and message for other errors and survives missing bodies', () => {
    expect(
      describeGatewayError({ status: 400, body: body('invalid_request', 'Bad') })
    ).toEqual({
      kind: 'request',
      status: 400,
      code: 'invalid_request',
      title: 'Request Failed',
      message: 'Bad'
    });
    expect(describeGatewayError({ status: 400, body: null }).message).toBe(
      'The gateway answered with status 400.'
    );
  });
});
