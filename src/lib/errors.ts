export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'LOCKED_ENTRY'
  | 'ROSTER_NOT_PUBLISHABLE'
  | 'RATE_LIMITED'
  | 'INTERNAL';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  LOCKED_ENTRY: 422,
  ROSTER_NOT_PUBLISHABLE: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

export const GENERIC_INTERNAL_MESSAGE = 'Something went wrong. Try again.';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  readonly details: unknown;
  readonly headers: Record<string, string>;

  constructor(
    code: ErrorCode,
    message: string,
    options?: { details?: unknown; headers?: Record<string, string>; cause?: unknown },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = STATUS_BY_CODE[code];
    this.details = options?.details;
    this.headers = options?.headers ?? {};
  }
}

export interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
    requestId: string;
  };
}

/**
 * Pick the API code for an unknown thrown value.
 * The request id is never placed here; it is added to every error body by the mapper.
 */
export function toErrorCode(error: unknown): ErrorCode {
  if (error instanceof AppError) return error.code;
  if (error === 'NOT_FOUND') return 'NOT_FOUND';
  if (error === 'FORBIDDEN') return 'FORBIDDEN';
  if (error === 'CONFLICT') return 'CONFLICT';
  if (error === 'LOCKED_ENTRY') return 'LOCKED_ENTRY';
  if (error === 'ROSTER_NOT_PUBLISHABLE') return 'ROSTER_NOT_PUBLISHABLE';
  if (error === 'PAYLOAD_TOO_LARGE') return 'PAYLOAD_TOO_LARGE';
  if (error === 'RATE_LIMITED') return 'RATE_LIMITED';
  return 'INTERNAL';
}

/** Map any thrown value to a safe status and standard error body. */
export function toErrorResponse(
  error: unknown,
  requestId: string,
): { status: number; body: ErrorBody; headers: Record<string, string> } {
  if (error instanceof AppError) {
    const body: ErrorBody = {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
        requestId,
      },
    };
    return { status: error.httpStatus, body, headers: error.headers };
  }

  return {
    status: 500,
    body: {
      error: {
        code: 'INTERNAL',
        message: GENERIC_INTERNAL_MESSAGE,
        requestId,
      },
    },
    headers: {},
  };
}
