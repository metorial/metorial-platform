import { describe, expect, it } from 'vitest';
import {
  detectCards,
  detectEmails,
  detectIbans,
  detectIps,
  detectPhones,
  detectSecrets,
  detectSsns,
  type Detector,
  type Span
} from '../src';

let found = (detector: Detector, text: string) => {
  let spans: Span[] = [];
  detector(text, spans);
  return spans.map(span => text.slice(span.start, span.end));
};

let typesOf = (detector: Detector, text: string) => {
  let spans: Span[] = [];
  detector(text, spans);
  return spans.map(span => span.type);
};

// Built at runtime so the fixtures never look like real credentials to secret scanners.
let fake = (...parts: string[]) => parts.join('');

describe('detectEmails', () => {
  it('finds addresses in prose and inside URLs', () => {
    expect(found(detectEmails, 'Write to john.doe+tag@example.co.uk today.')).toEqual([
      'john.doe+tag@example.co.uk'
    ]);
    expect(found(detectEmails, 'https://app.test/invite?email=jane@doe.org&x=1')).toEqual([
      'jane@doe.org'
    ]);
    expect(found(detectEmails, 'mailto:bob@corp.com.')).toEqual(['bob@corp.com']);
    expect(found(detectEmails, 'a@one.io, b@two.io')).toEqual(['a@one.io', 'b@two.io']);
  });

  it('ignores handles, hosts without a domain and invalid labels', () => {
    expect(found(detectEmails, 'ping @maria on slack')).toEqual([]);
    expect(found(detectEmails, 'root@localhost')).toEqual([]);
    expect(found(detectEmails, 'x@y.c')).toEqual([]);
    expect(found(detectEmails, 'x@-bad.com')).toEqual([]);
    expect(found(detectEmails, 'x@bad..com')).toEqual([]);
    expect(found(detectEmails, 'pkg@1.2.3')).toEqual([]);
  });
});

describe('detectPhones', () => {
  it('finds international and formatted North American numbers', () => {
    expect(found(detectPhones, 'Call +1 415 555 2671 now')).toEqual(['+1 415 555 2671']);
    expect(found(detectPhones, 'Call (415) 555-2671.')).toEqual(['(415) 555-2671']);
    expect(found(detectPhones, 'or 415.555.2671')).toEqual(['415.555.2671']);
    expect(found(detectPhones, 'or 1-415-555-2671')).toEqual(['1-415-555-2671']);
    expect(found(detectPhones, 'UK: +44 20 7946 0958')).toEqual(['+44 20 7946 0958']);
    expect(found(detectPhones, 'E.164 +14155552671')).toEqual(['+14155552671']);
    expect(found(detectPhones, 'US +1 (415) 555-2671')).toEqual(['+1 (415) 555-2671']);
  });

  it('ignores bare digit runs, dates, versions and other formats', () => {
    expect(found(detectPhones, 'id 4155552671')).toEqual([]);
    expect(found(detectPhones, 'ts 1700000000')).toEqual([]);
    expect(found(detectPhones, 'on 2024-01-15')).toEqual([]);
    expect(found(detectPhones, 'v1.2.3')).toEqual([]);
    expect(found(detectPhones, 'ssn 123-45-6789')).toEqual([]);
    expect(found(detectPhones, '415-555-26710')).toEqual([]);
    expect(found(detectPhones, '015-555-2671')).toEqual([]);
    expect(found(detectPhones, '+0 123 456 789')).toEqual([]);
    expect(found(detectPhones, '+12 34')).toEqual([]);
  });
});

describe('detectCards', () => {
  it('finds Luhn-valid numbers of the major networks', () => {
    expect(found(detectCards, 'card 4111 1111 1111 1111 exp 12/29')).toEqual([
      '4111 1111 1111 1111'
    ]);
    expect(found(detectCards, '4111-1111-1111-1111')).toEqual(['4111-1111-1111-1111']);
    expect(found(detectCards, '5555555555554444')).toEqual(['5555555555554444']);
    expect(found(detectCards, 'amex 3782 822463 10005')).toEqual(['3782 822463 10005']);
  });

  it('rejects failed checksums, unknown issuers and malformed grouping', () => {
    expect(found(detectCards, '4111111111111112')).toEqual([]);
    expect(found(detectCards, '1234567812345670')).toEqual([]);
    expect(found(detectCards, '4111 1111-1111 1111')).toEqual([]);
    expect(found(detectCards, '41 11 11 11 11 11 11 11')).toEqual([]);
    expect(found(detectCards, '41111111111111110000')).toEqual([]);
    expect(found(detectCards, 'x4111111111111111')).toEqual([]);
  });
});

describe('detectIbans', () => {
  it('finds checksum-valid IBANs, printed or compact', () => {
    expect(found(detectIbans, 'IBAN DE89 3704 0044 0532 0130 00, thanks')).toEqual([
      'DE89 3704 0044 0532 0130 00'
    ]);
    expect(found(detectIbans, 'GB82WEST12345698765432')).toEqual(['GB82WEST12345698765432']);
  });

  it('rejects bad checksums, wrong lengths and glued words', () => {
    expect(found(detectIbans, 'DE89 3704 0044 0532 0130 01')).toEqual([]);
    expect(found(detectIbans, 'DE89 3704 0044 0532 0130')).toEqual([]);
    expect(found(detectIbans, 'DE89370400440532013000X')).toEqual([]);
    expect(found(detectIbans, 'ZZ89370400440532013000')).toEqual([]);
  });
});

describe('detectSsns', () => {
  it('finds dashed social security numbers', () => {
    expect(found(detectSsns, 'SSN: 123-45-6789.')).toEqual(['123-45-6789']);
  });

  it('rejects numbers that are never issued and other shapes', () => {
    for (let value of [
      '000-12-3456',
      '666-12-3456',
      '900-12-3456',
      '123-00-6789',
      '123-45-0000'
    ]) {
      expect(found(detectSsns, value)).toEqual([]);
    }
    expect(found(detectSsns, '123456789')).toEqual([]);
    expect(found(detectSsns, '1123-45-6789')).toEqual([]);
    expect(found(detectSsns, '123-45-6789-1')).toEqual([]);
  });
});

describe('detectIps', () => {
  it('finds IPv4 and IPv6 addresses', () => {
    expect(found(detectIps, 'host 192.168.0.1.')).toEqual(['192.168.0.1']);
    expect(found(detectIps, 'from 10.0.0.255:8080')).toEqual(['10.0.0.255']);
    expect(found(detectIps, 'v6 2001:db8:85a3::8a2e:370:7334 here')).toEqual([
      '2001:db8:85a3::8a2e:370:7334'
    ]);
    expect(found(detectIps, '2001:0db8:85a3:0000:0000:8a2e:0370:7334')).toEqual([
      '2001:0db8:85a3:0000:0000:8a2e:0370:7334'
    ]);
    expect(found(detectIps, 'link fe80::1c:2')).toEqual(['fe80::1c:2']);
  });

  it('ignores invalid octets, versions, times and code', () => {
    expect(found(detectIps, '256.1.1.1')).toEqual([]);
    expect(found(detectIps, '1.2.3')).toEqual([]);
    expect(found(detectIps, 'v1.2.3.4')).toEqual([]);
    expect(found(detectIps, '1.2.3.4.5')).toEqual([]);
    expect(found(detectIps, 'at 12:30:45')).toEqual([]);
    expect(found(detectIps, 'std::vector')).toEqual([]);
    expect(found(detectIps, 'loopback ::1')).toEqual([]);
  });
});

describe('detectSecrets', () => {
  let secrets: [string, string][] = [
    ['aws_access_key', fake('AKIA', 'IOSFODNN7EXAMPLE')],
    ['github_token', fake('ghp_', 'a'.repeat(36))],
    ['github_token', fake('github_pat_', 'A'.repeat(22), '_', 'b'.repeat(59))],
    ['anthropic_key', fake('sk-ant-', 'api03-', 'x'.repeat(40))],
    ['openai_key', fake('sk-', 'proj-', 'y'.repeat(40))],
    ['openai_key', fake('sk-', 'Z'.repeat(48))],
    ['stripe_key', fake('sk_', 'live_', 'c'.repeat(24))],
    ['slack_token', fake('xox', 'b-', '123456789012-abcdefABCDEF')],
    [
      'slack_webhook',
      fake('https://hooks.slack.com/services/', 'T0000000', '/B0000000/', 'X'.repeat(24))
    ],
    ['google_api_key', fake('AIza', 'S'.repeat(35))],
    ['google_oauth_secret', fake('GOCSPX-', 'q'.repeat(28))],
    ['metorial_key', fake('metorial_', 'aigt_', 'A1b2C3d4E5f6G7h8', '_', 'Z'.repeat(40))],
    [
      'jwt',
      fake('eyJ', 'hbGciOiJIUzI1NiJ9', '.eyJ', 'zdWIiOiIxMjM0In0', '.', 'sig_nature-123')
    ]
  ];

  it.each(secrets)('finds %s keys', (type, secret) => {
    let text = `key: ${secret} end`;

    expect(found(detectSecrets, text)).toEqual([secret]);
    expect(typesOf(detectSecrets, text)).toEqual([type]);
  });

  it('finds PEM private keys including their body', () => {
    let pem = fake(
      '-----BEGIN RSA ',
      'PRIVATE KEY-----\nMIIabc\ndef\n-----END RSA ',
      'PRIVATE KEY-----'
    );
    let text = `here:\n${pem}\nthanks`;

    expect(found(detectSecrets, text)).toEqual([pem]);
    expect(typesOf(detectSecrets, text)).toEqual(['private_key']);
  });

  it('takes the header alone when a PEM key has no footer', () => {
    let header = fake('-----BEGIN ', 'PRIVATE KEY-----');
    expect(found(detectSecrets, `${header}\nMIIabc`)).toEqual([header]);
  });

  it('ignores short or embedded lookalikes and publishable keys', () => {
    expect(found(detectSecrets, 'sk-short and AKIA123')).toEqual([]);
    expect(found(detectSecrets, fake('task-ant-', 'x'.repeat(40)))).toEqual([]);
    expect(found(detectSecrets, fake('xAKIA', 'IOSFODNN7EXAMPLE'))).toEqual([]);
    expect(found(detectSecrets, fake('metorial_', 'pk_', 'a'.repeat(30)))).toEqual([]);
    expect(found(detectSecrets, 'metorial_spend_usd')).toEqual([]);
  });
});
