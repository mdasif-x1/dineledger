import { addDaysToBusinessDate, getBusinessDate } from "@/lib/time";
import { requirePageSession } from "@/platform/pageAuth";

export const dynamic = "force-dynamic";

export default async function OwnerExportsPage() {
  await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const to = getBusinessDate();
  const from = addDaysToBusinessDate(to, -29);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="portal-display text-3xl text-[#4a1815]">CSV exports</h1>
        <p className="mt-1 text-sm text-[#64748b]">
          Downloads are formula-escaped for Excel/Sheets safety, audited, and limited to 5 exports per
          hour. Available even when the account is suspended.
        </p>
      </div>
      <div className="space-y-3">
        <a
          href={`/api/v1/exports/bills.csv?from=${from}&to=${to}`}
          className="flex min-h-14 items-center justify-between rounded-2xl border border-[#e5dccb] bg-white px-5 text-sm font-semibold text-[#0f172a] shadow-xs hover:border-[#4a1815] transition"
        >
          <span>Paid bills ({from} to {to})</span>
          <span className="rounded-full bg-[#4a1815] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">Download CSV</span>
        </a>
        <a
          href={`/api/v1/exports/daily.csv?from=${from}&to=${to}`}
          className="flex min-h-14 items-center justify-between rounded-2xl border border-[#e5dccb] bg-white px-5 text-sm font-semibold text-[#0f172a] shadow-xs hover:border-[#4a1815] transition"
        >
          <span>Daily sales summary ({from} to {to})</span>
          <span className="rounded-full bg-[#4a1815] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">Download CSV</span>
        </a>
        <a
          href="/api/v1/exports/customers.csv"
          className="flex min-h-14 items-center justify-between rounded-2xl border border-[#e5dccb] bg-white px-5 text-sm font-semibold text-[#0f172a] shadow-xs hover:border-[#4a1815] transition"
        >
          <span>All customers</span>
          <span className="rounded-full bg-[#4a1815] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">Download CSV</span>
        </a>
      </div>
    </div>
  );
}
