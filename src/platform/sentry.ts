import { getEnv } from "./env";

/**
 * Lightweight, zero-dependency Sentry error envelope reporter (TRD §10).
 * No-ops when SENTRY_DSN is empty (local/dev); never blocks request responses
 * and never forwards request bodies, cookies, or PII.
 */
export function reportErrorToSentry(err: unknown, context: { requestId: string; route?: string }): void {
  let dsn = "";
  try {
    dsn = getEnv().SENTRY_DSN.trim();
  } catch {
    return;
  }
  if (!dsn) return;

  try {
    const parsed = new URL(dsn);
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, "");
    if (!publicKey || !projectId) return;

    const envelopeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`;
    const eventId = context.requestId.replace(/[^a-f0-9]/gi, "").slice(0, 32).padEnd(32, "0");
    const message = err instanceof Error ? err.message : "Unhandled server error";
    const name = err instanceof Error ? err.name : "Error";

    const header = JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() });
    const itemHeader = JSON.stringify({ type: "event" });
    const payload = JSON.stringify({
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: "node",
      level: "error",
      tags: { requestId: context.requestId, ...(context.route ? { route: context.route } : {}) },
      exception: { values: [{ type: name, value: message }] },
    });

    void fetch(envelopeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=dineledger/0.1`,
      },
      body: `${header}\n${itemHeader}\n${payload}`,
      signal: AbortSignal.timeout(2500),
    }).catch(() => {});
  } catch {
    // Ignore malformed DSN or network errors
  }
}
