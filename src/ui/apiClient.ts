"use client";

export interface ApiErrorShape {
  code: string;
  message: string;
  requestId?: string;
  fields?: Record<string, string>;
  status: number;
  retryAfter?: string | null;
}

export type ApiResult<T> = { ok: true; data: T; status: number } | { ok: false; error: ApiErrorShape };

export async function apiRequest<T>(
  url: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    idempotencyKey?: string;
  } = {},
): Promise<ApiResult<T>> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {};
  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
  }
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  try {
    const res = await fetch(url, {
      method,
      credentials: "same-origin",
      headers,
      cache: "no-store",
      ...(method !== "GET" ? { body: JSON.stringify(options.body ?? {}) } : {}),
    });

    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        parsed = null;
      }
    }

    if (res.ok) {
      return { ok: true, data: (parsed ?? {}) as T, status: res.status };
    }

    const errObj = (parsed as { error?: { code?: string; message?: string; requestId?: string; fields?: Record<string, string> } } | null)?.error;
    return {
      ok: false,
      error: {
        code: errObj?.code ?? "INTERNAL",
        message: errObj?.message ?? "Request failed. Please try again.",
        requestId: errObj?.requestId ?? res.headers.get("x-request-id") ?? undefined,
        fields: errObj?.fields,
        status: res.status,
        retryAfter: res.headers.get("retry-after"),
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "NETWORK",
        message: "Connection issue. Please check network and retry.",
        status: 0,
      },
    };
  }
}

export function formatRupeesFromPaise(paise: number): string {
  const whole = paise % 100 === 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(paise / 100);
}

export function formatDateTimeIst(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}
