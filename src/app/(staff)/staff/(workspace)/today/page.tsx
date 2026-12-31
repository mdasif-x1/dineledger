import { formatInr } from "@/lib/money";
import { getTodayReport } from "@/modules/reports";
import { requirePageSession } from "@/platform/pageAuth";

export const dynamic = "force-dynamic";

export default async function StaffTodayPage() {
  const { tenant } = await requirePageSession({
    roles: ["staff", "owner"],
    loginPath: "/staff/login",
    changeSecretPath: "/staff/change-password",
  });
  const today = await getTodayReport(tenant.id);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="portal-display text-3xl text-[#4a1815]">Today&apos;s counter summary</h1>
        <p className="mt-1 text-xs font-medium text-[#64748b]">Business date (IST): {today.businessDate}</p>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#e5dccb] bg-white p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7f1d1d]">Paid bills</p>
          <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#0f172a]">{today.billsCount}</p>
        </div>
        <div className="rounded-2xl border border-[#e5dccb] bg-white p-5 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7f1d1d]">Collected total</p>
          <p className="mt-1.5 text-3xl font-bold tabular-nums text-[#4a1815]">{formatInr(today.totalPaise)}</p>
        </div>
      </div>
      <p className="text-xs text-[#64748b]">
        Voided bills are excluded. Totals represent sales, not profit.
      </p>
    </div>
  );
}
