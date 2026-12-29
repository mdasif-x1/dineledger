// Standard error envelope & codes (TRD §9).

export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "SUSPENDED"
  | "IDEMPOTENCY_MISMATCH"
  | "LOCKED"
  | "RATE_LIMITED"
  | "INTERNAL";

export const ERROR_STATUS: Record<ErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  SUSPENDED: 403,
  IDEMPOTENCY_MISMATCH: 422,
  LOCKED: 423,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

export interface FieldErrors {
  [field: string]: string;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields?: FieldErrors;
  readonly retryAfterSeconds?: number;

  constructor(
    code: ErrorCode,
    message: string,
    options?: { fields?: FieldErrors; retryAfterSeconds?: number; cause?: unknown },
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.fields = options?.fields;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export interface ErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    requestId: string;
    fields?: FieldErrors;
  };
}

export function toErrorResponse(
  err: unknown,
  requestId: string,
): { status: number; body: ErrorEnvelope; retryAfter?: number } {
  if (err instanceof AppError) {
    return {
      status: err.status,
      retryAfter: err.retryAfterSeconds,
      body: {
        error: {
          code: err.code,
          message: err.message,
          requestId,
          ...(err.fields ? { fields: err.fields } : {}),
        },
      },
    };
  }

  return {
    status: 500,
    body: {
      error: {
        code: "INTERNAL",
        message: "An unexpected error occurred.",
        requestId,
      },
    },
  };
}
