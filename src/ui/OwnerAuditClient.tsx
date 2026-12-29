"use client";

import { useState } from "react";
import { apiRequest, formatDateTimeIst } from "./apiClient";
import { StatusBanner } from "./UtilityShell";

export interface AuditRow {
  id: string;
  actorId: string;
  role: string;
  action: string;
  targetId: string | null;
  flags: string[];
  requestId: string;
  at: string;
}

export function OwnerAuditClient(props: {
  initialItems: AuditRow[];
  initialCursor: string | null;
}) {
  const [items, setItems] = useState(props.initialItems);
  const [cursor, setCursor] = useState(props.initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    if (!cursor) return;
    setLoading(true);
    setError(null);
    const res = await apiRequest<{ items: AuditRow[]; nextCursor: string | null }>(
      `/api/v1/audit?limit=25&cursor=${cursor}`,
    );
    setLoading(false);
    if (!res.ok) return setError(res.error.message);
    setItems((prev) => [...prev, ...res.data.items]);
    setCursor(res.data.nextCursor);
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-semibold">Activity log</h1>
      <p className="text-xs text-[#475569]">Append-only audit trail. Secrets and phone numbers are never stored here.</p>
      {error && <StatusBanner tone="error" message={error} />}
      <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
            <tr>
              <th className="px-4 py-3">Time (IST)</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Flags</th>
              <th className="px-4 py-3">Request ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {items.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-2.5 whitespace-nowrap">{formatDateTimeIst(a.at)}</td>
                <td className="px-4 py-2.5 font-mono font-medium">{a.action}</td>
                <td className="px-4 py-2.5">{a.role}</td>
                <td className="px-4 py-2.5 text-[#B45309]">{a.flags.join(", ") || "—"}</td>
                <td className="px-4 py-2.5 font-mono text-[#64748B]">{a.requestId.slice(0, 12)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cursor && (
        <button
          type="button"
          disabled={loading}
          onClick={loadMore}
          className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-5 text-sm font-medium"
        >
          {loading ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}
