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
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">Today&apos;s counter summary</h1>
      <p className="text-xs text-[#475569]">Business date (IST): {today.businessDate}</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Paid bills</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{today.billsCount}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-medium text-[#64748B]">Collected total</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{formatInr(today.totalPaise)}</p>
        </div>
      </div>
      <p className="text-xs text-[#64748B]">
        Voided bills are excluded. Totals represent sales, not profit.
      </p>
    </div>
  );
}
