/**
 * The only file that knows which error reporting service the app uses.
 *
 * Nothing is sent without EXPO_PUBLIC_SENTRY_DSN, or from development and test builds.
 * A report is rebuilt from a list of safe fields, so that names, search text, email
 * links and sessions cannot travel in it.
 */
import type * as SentryModule from '@sentry/react-native';
import { Platform } from 'react-native';

/** Reports for each app launch, so that a lost connection does not make a flood. */
const MAX_REPORTS = 20;
/** Reports kept on the device while it is offline. */
const MAX_STORED_REPORTS = 10;

/** Only these errors come from the code itself, so their message does not quote user data. */
const TYPES_WITH_SAFE_MESSAGE = new Set(['TypeError', 'ReferenceError']);

type ErrorEvent = SentryModule.ErrorEvent;
type Exception = SentryModule.Exception;

let sentry: typeof SentryModule | null = null;
let sent = new Set<string>();

function scrubMessage(message: string): string {
  return message
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[link]')
    .replace(/[^\s@"']+@[^\s@"']+/g, '[email]')
    .slice(0, 200);
}

/** A short code such as PGRST116 or a status. Anything else could be user data. */
function safeCode(value: unknown): string | undefined {
  const text = typeof value === 'number' ? String(value) : value;
  return typeof text === 'string' && /^[A-Za-z0-9_]{1,24}$/.test(text) ? text : undefined;
}

function scrubException(exception: Exception, where: string | undefined): Exception {
  const type = /^[A-Za-z]{1,40}$/.test(exception.type ?? '') ? exception.type! : 'Error';
  const value =
    TYPES_WITH_SAFE_MESSAGE.has(type) && exception.value
      ? scrubMessage(exception.value)
      : (where ?? 'message removed');
  return {
    type,
    value,
    mechanism: exception.mechanism && {
      type: exception.mechanism.type,
      handled: exception.mechanism.handled,
    },
    stacktrace: exception.stacktrace && {
      frames: exception.stacktrace.frames?.map((frame) => ({
        // A web address can carry an email link code after the ? or #.
        filename: frame.filename?.split(/[?#]/)[0],
        function: frame.function,
        lineno: frame.lineno,
        colno: frame.colno,
        in_app: frame.in_app,
        platform: frame.platform,
      })),
    },
  };
}

function pick(source: object | undefined, keys: string[]): Record<string, unknown> {
  const from = (source ?? {}) as Record<string, unknown>;
  return Object.fromEntries(keys.filter((key) => from[key] !== undefined).map((key) => [key, from[key]]));
}

/** Builds the report that leaves the device. A field that is not copied here is not sent. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const where = typeof event.tags?.where === 'string' ? event.tags.where : undefined;
  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    release: event.release,
    dist: event.dist,
    environment: event.environment,
    sdk: event.sdk,
    debug_meta: event.debug_meta,
    exception: event.exception && {
      values: event.exception.values?.map((value) => scrubException(value, where)),
    },
    fingerprint: where ? ['{{ default }}', where] : undefined,
    tags: { ...pick(event.tags, ['where', 'code', 'event.origin', 'event.environment']), os: Platform.OS },
    contexts: {
      app: pick(event.contexts?.app, ['app_version', 'app_build', 'app_identifier']),
      os: pick(event.contexts?.os, ['name', 'version']),
      device: pick(event.contexts?.device, ['manufacturer', 'model', 'simulator']),
    },
  };
}

/** One report for each kind of failure in a launch. A crash is always sent. */
function limitReports(event: ErrorEvent): ErrorEvent | null {
  if (event.level === 'fatal') return event;
  const exception = event.exception?.values?.at(-1);
  const frame = exception?.stacktrace?.frames?.at(-1);
  const key = [
    event.tags?.where ?? `${frame?.function}:${frame?.lineno}:${frame?.colno}`,
    exception?.type,
    event.tags?.code,
  ].join('|');
  if (sent.has(key) || sent.size >= MAX_REPORTS) return null;
  sent.add(key);
  return event;
}

export function initErrorReporting(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (!dsn || __DEV__ || process.env.NODE_ENV === 'test') return;

  // Loaded only here, so that a build without a key does not touch the library.
  const Sentry: typeof SentryModule = require('@sentry/react-native');
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    // Breadcrumbs record links, requests and console lines.
    maxBreadcrumbs: 0,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableAutoSessionTracking: false,
    enableAutoPerformanceTracing: false,
    enableCaptureFailedRequests: false,
    sendClientReports: false,
    maxCacheItems: MAX_STORED_REPORTS,
    beforeSend: (event) => limitReports(scrubEvent(event)),
  });
  sentry = Sentry;
}

/**
 * Records a failure: in the console as before, and in the reporting service.
 *
 * `where` is sent as written, so it must be a fixed text and never hold user data.
 */
export function reportError(where: string, error: unknown): void {
  console.error(`${where}:`, error);
  if (!sentry) return;

  const details = (typeof error === 'object' && error !== null ? error : {}) as {
    code?: unknown;
    status?: unknown;
  };
  const code = safeCode(details.code) ?? safeCode(details.status);
  // Supabase can fail with a plain object. The new Error gives the report a stack.
  sentry.captureException(error instanceof Error ? error : new Error(where), {
    tags: code ? { where, code } : { where },
  });
}
