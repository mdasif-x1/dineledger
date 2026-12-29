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
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">CSV exports</h1>
      <p className="text-sm text-[#475569]">
        Downloads are formula-escaped for Excel/Sheets safety, audited, and limited to 5 exports per
        hour. Available even when the account is suspended.
      </p>
      <div className="space-y-3">
        <a
          href={`/api/v1/exports/bills.csv?from=${from}&to=${to}`}
          className="flex min-h-14 items-center justify-between rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-medium hover:bg-[#F8FAFC]"
        >
          <span>Paid bills ({from} to {to})</span>
          <span className="text-xs text-[#475569]">Download CSV</span>
        </a>
        <a
          href={`/api/v1/exports/daily.csv?from=${from}&to=${to}`}
          className="flex min-h-14 items-center justify-between rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-medium hover:bg-[#F8FAFC]"
        >
          <span>Daily sales summary ({from} to {to})</span>
          <span className="text-xs text-[#475569]">Download CSV</span>
        </a>
        <a
          href="/api/v1/exports/customers.csv"
          className="flex min-h-14 items-center justify-between rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-medium hover:bg-[#F8FAFC]"
        >
          <span>All customers</span>
          <span className="text-xs text-[#475569]">Download CSV</span>
        </a>
      </div>
    </div>
  );
}
