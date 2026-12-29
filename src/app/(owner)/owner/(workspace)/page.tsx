import { formatInr } from "@/lib/money";
import { addDaysToBusinessDate, getBusinessDate } from "@/lib/time";
import {
  getItemPerformanceReport,
  getOwnerSummaryReport,
  getRewardsReport,
  getSalesBreakdownReport,
} from "@/modules/reports";
import { requirePageSession } from "@/platform/pageAuth";

export const dynamic = "force-dynamic";

export default async function OwnerOverviewPage() {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const today = getBusinessDate();
  const range = { from: addDaysToBusinessDate(today, -29), to: today };

  const [summary, sales, items, rewards] = await Promise.all([
    getOwnerSummaryReport(tenant.id, range),
    getSalesBreakdownReport(tenant.id, range),
    getItemPerformanceReport(tenant.id, range),
    getRewardsReport(tenant.id, range),
  ]);

  const maxDailyPaise = Math.max(1, ...sales.daily.map((d) => d.totalPaise));
  const maxHourBills = Math.max(1, ...sales.busiestHours.map((h) => h.billsCount));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Overview</h1>
          <p className="text-xs text-[#475569]">
            Last 30 days (IST): {range.from} to {range.to} · Voided bills excluded
          </p>
        </div>
        <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-medium text-[#334155]">
          Figures are sales, not profit
        </span>
      </div>

      {/* Primary KPIs */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs font-medium text-[#64748B]">Today</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatInr(summary.today.totalPaise)}</p>
          <p className="text-xs text-[#64748B]">{summary.today.billsCount} paid bills</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs font-medium text-[#64748B]">Last 7 days</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatInr(summary.week.totalPaise)}</p>
          <p className="text-xs text-[#64748B]">{summary.week.billsCount} paid bills</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs font-medium text-[#64748B]">Month to date</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatInr(summary.month.totalPaise)}</p>
          <p className="text-xs text-[#64748B]">
            {summary.month.momDeltaPct !== null
              ? `${summary.month.momDeltaPct >= 0 ? "+" : ""}${summary.month.momDeltaPct}% vs prev MTD`
              : "No prior MTD baseline"}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <p className="text-xs font-medium text-[#64748B]">Average bill (30d)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {formatInr(summary.selectedRange.avgBillPaise)}
          </p>
          <p className="text-xs text-[#64748B]">{summary.selectedRange.billsCount} bills total</p>
        </div>
      </div>

      {/* Pilot KPIs (PRD §7) */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
        <h2 className="text-sm font-semibold">Loyalty &amp; pilot metrics (30d)</h2>
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4 text-sm">
          <div>
            <p className="text-xs text-[#64748B]">Phone capture rate</p>
            <p className="text-xl font-semibold tabular-nums">{summary.pilotKpis.phoneCapturePct}%</p>
            <p className="text-xs text-[#64748B]">
              {summary.pilotKpis.billsWithPhone}/{summary.selectedRange.billsCount} bills
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">30-day returning members</p>
            <p className="text-xl font-semibold tabular-nums">{summary.pilotKpis.returning30dPct}%</p>
            <p className="text-xs text-[#64748B]">
              {summary.pilotKpis.returning30dCount}/{summary.pilotKpis.totalCustomers} members
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Rewards redeemed</p>
            <p className="text-xl font-semibold tabular-nums">{rewards.redeemed}</p>
            <p className="text-xs text-[#64748B]">
              {rewards.unlocked} unlocked · {rewards.expired} expired
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748B]">Discount given</p>
            <p className="text-xl font-semibold tabular-nums">{formatInr(summary.pilotKpis.totalDiscountPaise)}</p>
            <p className="text-xs text-[#64748B]">Redemption rate {rewards.redemptionRatePct}%</p>
          </div>
        </div>
      </section>

      {/* Pure CSS bars: zero chart library! */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
          <h2 className="text-sm font-semibold">Daily sales (IST)</h2>
          {sales.daily.length === 0 ? (
            <p className="text-sm text-[#64748B]">No paid bills in this window yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {sales.daily.map((d) => (
                <div key={d.businessDate} className="grid grid-cols-[90px_1fr_80px] items-center gap-2 text-xs">
                  <span className="tabular-nums text-[#475569]">{d.businessDate}</span>
                  <div className="h-3 rounded bg-[#F1F5F9] overflow-hidden">
                    <div
                      className="h-full bg-[#0F172A] rounded"
                      style={{ width: `${Math.max(4, Math.round((d.totalPaise / maxDailyPaise) * 100))}%` }}
                    />
                  </div>
                  <span className="text-right font-medium tabular-nums">{formatInr(d.totalPaise)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3">
          <h2 className="text-sm font-semibold">Busiest hours (IST)</h2>
          <div className="space-y-1">
            <div className="flex items-end gap-1 h-36 pt-2">
              {sales.busiestHours.map((h) => (
                <div
                  key={h.hour}
                  title={`${h.hour}:00 — ${h.billsCount} bills`}
                  className="flex-1 rounded-t bg-[#334155]"
                  style={{
                    height:
                      h.billsCount > 0
                        ? `${Math.max(8, Math.round((h.billsCount / maxHourBills) * 100))}%`
                        : "2px",
                    opacity: h.billsCount > 0 ? 1 : 0.2,
                  }}
                />
              ))}
            </div>
            <div className="flex gap-1">
              {sales.busiestHours.map((h) => (
                <span
                  key={h.hour}
                  className="flex-1 text-center text-[10px] text-[#64748B] tabular-nums"
                >
                  {h.hour % 4 === 0 ? h.hour : ""}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Best & worst sellers */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
          <h2 className="text-sm font-semibold">Best-selling items</h2>
          {items.bestSellers.length === 0 ? (
            <p className="text-sm text-[#64748B]">No item sales yet.</p>
          ) : (
            <ul className="divide-y divide-[#F1F5F9] text-sm">
              {items.bestSellers.slice(0, 8).map((i) => (
                <li key={i.itemId} className="flex justify-between py-2">
                  <span className="truncate pr-2">{i.name}</span>
                  <span className="shrink-0 tabular-nums font-medium">
                    {i.qty} sold · {formatInr(i.revenuePaise)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
          <h2 className="text-sm font-semibold">Slowest active items (excludes archived &amp; &lt;7d new)</h2>
          {items.worstSellers.length === 0 ? (
            <p className="text-sm text-[#64748B]">All active items are under 7 days old.</p>
          ) : (
            <ul className="divide-y divide-[#F1F5F9] text-sm">
              {items.worstSellers.slice(0, 8).map((i) => (
                <li key={i.itemId} className="flex justify-between py-2">
                  <span className="truncate pr-2">{i.name}</span>
                  <span className="shrink-0 tabular-nums text-[#64748B]">{i.qty} sold</span>
                </li>
              ))}
            </ul>
          )}
          {items.newItemsUnder7Days.length > 0 && (
            <p className="pt-2 text-xs text-[#64748B]">
              New items (&lt;7 days): {items.newItemsUnder7Days.map((n) => n.name).join(", ")}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
