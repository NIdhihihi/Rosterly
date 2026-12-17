import { randomUUID } from 'node:crypto';
import type { LogLevel } from './env';

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY = /password|token|secret|authorization|cookie|database_url/i;
const MAX_STRING_LENGTH = 200;
const MAX_DEPTH = 6;

export type LogSink = (line: string) => void;

function capString(value: string): string {
  return value.length > MAX_STRING_LENGTH ? value.slice(0, MAX_STRING_LENGTH) : value;
}

/** Deep-copy a value for logging: remove sensitive keys and cap strings at 200 chars. */
export function redact(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return capString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'function' || typeof value === 'symbol') return '[unloggable]';
  if (depth >= MAX_DEPTH) return '[max-depth]';

  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return { name: value.name, message: capString(value.message) };
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    return value.map((item) => redact(item, depth + 1, seen));
  }
  if (typeof value === 'object') {
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEY.test(key) ? '[REDACTED]' : redact(item, depth + 1, seen);
    }
    return out;
  }
  return String(value);
}

export interface Logger {
  debug(msg: string, fields?: Record<string, unknown>): void;
  info(msg: string, fields?: Record<string, unknown>): void;
  warn(msg: string, fields?: Record<string, unknown>): void;
  error(msg: string, fields?: Record<string, unknown>): void;
  child(fields: Record<string, unknown>): Logger;
}

export interface LoggerOptions {
  level: LogLevel;
  sink?: LogSink;
  base?: Record<string, unknown>;
}

function normalizeLevel(value: string | undefined): LogLevel {
  if (value === 'debug' || value === 'info' || value === 'warn' || value === 'error') return value;
  return 'info';
}

export function createLogger(options: LoggerOptions): Logger {
  const sink: LogSink = options.sink ?? ((line) => process.stdout.write(`${line}\n`));
  const base = options.base ?? {};

  function write(level: LogLevel, msg: string, fields?: Record<string, unknown>): void {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[options.level]) return;
    const merged = { ...base, ...(fields ?? {}), msg };
    const safe = redact(merged) as Record<string, unknown>;
    const line = JSON.stringify({
      time: new Date().toISOString(),
      level,
      ...safe,
    });
    sink(line);
  }

  return {
    debug: (msg, fields) => write('debug', msg, fields),
    info: (msg, fields) => write('info', msg, fields),
    warn: (msg, fields) => write('warn', msg, fields),
    error: (msg, fields) => write('error', msg, fields),
    child: (fields) => createLogger({ level: options.level, sink, base: { ...base, ...fields } }),
  };
}

/** Default application logger. LOG_LEVEL comes from the validated env at startup. */
export const logger: Logger = createLogger({
  level: normalizeLevel(process.env.LOG_LEVEL),
});

export function newRequestId(): string {
  return randomUUID();
}
