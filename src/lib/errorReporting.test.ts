const mockInit = jest.fn();
const mockCapture = jest.fn();
jest.mock('@sentry/react-native', () => ({ init: mockInit, captureException: mockCapture }));

type Reporting = typeof import('./errorReporting');

const DSN = 'https://public@o1.ingest.example/2';
const env = process.env as Record<string, string | undefined>;
const globals = globalThis as unknown as { __DEV__: boolean };
const originalNodeEnv = env.NODE_ENV;

function load({ dsn, dev, nodeEnv }: { dsn?: string; dev: boolean; nodeEnv: string }): Reporting {
  jest.resetModules();
  if (dsn) env.EXPO_PUBLIC_SENTRY_DSN = dsn;
  else delete env.EXPO_PUBLIC_SENTRY_DSN;
  globals.__DEV__ = dev;
  env.NODE_ENV = nodeEnv;
  const reporting: Reporting = require('./errorReporting');
  reporting.initErrorReporting();
  return reporting;
}

const release = { dsn: DSN, dev: false, nodeEnv: 'production' };

beforeEach(() => {
  mockInit.mockClear();
  mockCapture.mockClear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  delete env.EXPO_PUBLIC_SENTRY_DSN;
  globals.__DEV__ = true;
  env.NODE_ENV = originalNodeEnv;
});

describe('when nothing may be sent', () => {
  it.each([
    ['there is no key', { dev: false, nodeEnv: 'production' }],
    ['the build is a development build', { dsn: DSN, dev: true, nodeEnv: 'development' }],
    ['the tests run', { dsn: DSN, dev: false, nodeEnv: 'test' }],
  ])('only writes to the console when %s', (_case, options) => {
    const failure = new Error('boom');
    load(options).reportError('Error loading stores', failure);

    expect(mockInit).not.toHaveBeenCalled();
    expect(mockCapture).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('Error loading stores:', failure);
  });
});

describe('a release build with a key', () => {
  it('starts the service without personal data, breadcrumbs or screenshots', () => {
    load(release);

    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: DSN,
        sendDefaultPii: false,
        maxBreadcrumbs: 0,
        attachScreenshot: false,
        attachViewHierarchy: false,
        enableAutoSessionTracking: false,
      }),
    );
    const options = mockInit.mock.calls[0][0];
    expect(options.replaysSessionSampleRate).toBeUndefined();
    expect(options.replaysOnErrorSampleRate).toBeUndefined();
  });

  it('sends an error with the place and its code', () => {
    const { reportError } = load(release);
    const failure = new Error('boom');
    reportError('Error loading stores', failure);

    expect(mockCapture).toHaveBeenCalledWith(failure, { tags: { where: 'Error loading stores' } });

    reportError('search_catalog RPC failed', { code: 'PGRST116', message: 'for ada@example.com' });
    const [sentError, hint] = mockCapture.mock.calls[1];
    expect(sentError.message).toBe('search_catalog RPC failed');
    expect(hint).toEqual({ tags: { where: 'search_catalog RPC failed', code: 'PGRST116' } });
  });

  const failure = (where: string, level = 'error') => ({
    level,
    tags: { where },
    exception: { values: [{ type: 'Error', value: 'offline' }] },
  });

  it('sends one report for a failure that repeats, and stops at a limit', () => {
    load(release);
    const { beforeSend } = mockInit.mock.calls[0][0];

    expect(beforeSend(failure('Error loading stores'))).not.toBeNull();
    expect(beforeSend(failure('Error loading stores'))).toBeNull();

    const others = Array.from({ length: 40 }, (_, i) => beforeSend(failure(`place ${i}`)));
    expect(others.filter(Boolean)).toHaveLength(19);
    expect(beforeSend(failure('crash', 'fatal'))).not.toBeNull();
  });
});

describe('scrubEvent', () => {
  const personal = [
    'ada@example.com',
    'ada_lovelace',
    'Ada Lovelace',
    'eyJhbGciOi.session.token',
    'com.celestialdragonfly.malle://auth/callback?code=abc123',
    'red linen dress',
    'installation-7f3a',
  ];
  const [email, username, name, session, link, search, installation] = personal;

  const event = (type: string, value: string) => ({
    type: undefined,
    release: 'com.celestialdragonfly.malle@1.0.0+1',
    message: search,
    user: { id: installation, email, username, ip_address: '10.0.0.1' },
    request: { url: link, headers: { Authorization: session } },
    breadcrumbs: [{ message: search, data: { url: link } }],
    extra: { __serialized__: { email, name } },
    server_name: name,
    tags: { where: 'Error loading stores', query: search },
    contexts: {
      device: { model: 'Pixel 8', name },
      app: { app_version: '1.0.0', device_app_hash: installation },
      response: { body: session },
    },
    exception: {
      values: [
        {
          type,
          value,
          mechanism: { type: 'generic', handled: true, data: { url: link } },
          stacktrace: {
            frames: [{ filename: `https://app.example/index.js?code=${session}`, lineno: 3, vars: { name } }],
          },
        },
      ],
    },
  });

  it('removes the personal data and keeps what a fix needs', () => {
    const { scrubEvent } = load(release);
    const report = scrubEvent(
      event('PostgrestError', `${name} ${username} searched ${search}, ${session}`) as never,
    );

    const text = JSON.stringify(report);
    for (const value of [...personal, 'eyJ', '10.0.0.1']) expect(text).not.toContain(value);
    expect(report.release).toBe('com.celestialdragonfly.malle@1.0.0+1');
    expect(report.tags).toEqual({ where: 'Error loading stores', os: 'ios' });
    expect(report.contexts?.device).toEqual({ model: 'Pixel 8' });
    expect(report.exception?.values?.[0].value).toBe('Error loading stores');
    expect(report.exception?.values?.[0].stacktrace?.frames?.[0]).toMatchObject({
      filename: 'https://app.example/index.js',
      lineno: 3,
    });
  });

  it('keeps the message of a programming error, without links or addresses', () => {
    const { scrubEvent } = load(release);
    const report = scrubEvent(event('TypeError', `cannot open ${link} for ${email}`) as never);

    expect(report.exception?.values?.[0].value).toBe('cannot open [link] for [email]');
  });
});
