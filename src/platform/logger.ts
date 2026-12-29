import pino from "pino";

// Redact sensitive keys recursively at every log call (TRD §6 & §12).
export const REDACT_PATHS = [
  "password",
  "*.password",
  "pin",
  "*.pin",
  "temporaryPin",
  "*.temporaryPin",
  "temporaryPassword",
  "*.temporaryPassword",
  "newPin",
  "*.newPin",
  "currentPin",
  "*.currentPin",
  "secret",
  "*.secret",
  "redeemCode",
  "*.redeemCode",
  "cookie",
  "*.cookie",
  "headers.cookie",
  "headers.authorization",
  "authorization",
  "req.headers.cookie",
  "req.headers.authorization",
  "phone",
  "*.phone",
  "body",
  "*.body",
];

export function createLogger(options?: {
  level?: string;
  destination?: pino.DestinationStream;
}): pino.Logger {
  const level = options?.level ?? process.env.LOG_LEVEL ?? "info";
  return pino(
    {
      level,
      base: {
        service: "dineledger",
        env: process.env.APP_ENV ?? "local",
      },
      redact: {
        paths: REDACT_PATHS,
        censor: "[REDACTED]",
      },
      timestamp: pino.stdTimeFunctions.isoTime,
    },
    options?.destination,
  );
}

export const logger = createLogger();
