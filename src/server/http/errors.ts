import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { ConfigError } from '../env';
import { log } from '../log';
import { recordServerError } from '../services/error-log';

/** Error codes the API returns. Messages are safe to show to users. */
export type ErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_FAILED'
  | 'UNAUTHENTICATED'
  | 'OTP_REQUIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'NOT_CONFIGURED'
  | 'UPSTREAM_FAILED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL';

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  OTP_REQUIRED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  NOT_CONFIGURED: 503,
  UPSTREAM_FAILED: 502,
  SERVICE_UNAVAILABLE: 503,
  INTERNAL: 500,
};

export class ApiError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly fields?: Record<string, string>,
    public readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
  get status() {
    return STATUS[this.code];
  }
}

export type ErrorBody = { error: { code: ErrorCode; message: string; fields?: Record<string, string> } };

export function fieldErrors(e: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of e.issues) {
    const k = i.path.join('.') || '_';
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

export function toResponse(err: unknown, route: string): NextResponse<ErrorBody> {
  if (err instanceof ApiError) {
    if (err.status >= 500) log.warn('api.error', { route, code: err.code });
    return NextResponse.json(
      { error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) } },
      { status: err.status, headers: { 'cache-control': 'no-store', ...err.headers } },
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: { code: 'VALIDATION_FAILED', message: 'Some fields are not valid.', fields: fieldErrors(err) },
      },
      { status: 400, headers: { 'cache-control': 'no-store' } },
    );
  }
  if (err instanceof ConfigError) {
    log.warn('api.config', { route, variables: err.variables.join(',') });
    return NextResponse.json(
      { error: { code: 'NOT_CONFIGURED', message: err.message } },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  }
  log.error('api.unhandled', err, { route });
  return NextResponse.json(
    { error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } },
    { status: 500, headers: { 'cache-control': 'no-store' } },
  );
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wraps a route handler: every thrown error becomes the documented JSON envelope. */
export function route<C = unknown>(name: string, fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      // faults (not validation, auth or "feature is off") are remembered for System check → Diagnostics
      if (err instanceof ConfigError) await recordServerError(name, 'config', err);
      else if (err instanceof ApiError) {
        if (err.code === 'INTERNAL' || err.code === 'UPSTREAM_FAILED' || err.code === 'SERVICE_UNAVAILABLE')
          await recordServerError(name, 'upstream', err);
      } else if (!(err instanceof ZodError)) await recordServerError(name, 'unhandled', err);
      return toResponse(err, name);
    }
  };
}

export const json = <T>(data: T, init?: ResponseInit) =>
  NextResponse.json(data, { ...init, headers: { 'cache-control': 'no-store', ...init?.headers } });
