import Link from "next/link";
import { notFound } from "next/navigation";
import { formatInr } from "@/lib/money";
import { getOwnerCustomerProfile } from "@/modules/reports";
import { requirePageSession } from "@/platform/pageAuth";
import { OwnerCustomerActions } from "@/ui/OwnerCustomersClient";

export const dynamic = "force-dynamic";

export default async function OwnerCustomerDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const { id } = await props.params;
  let profile;
  try {
    profile = await getOwnerCustomerProfile(tenant.id, id);
  } catch {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/owner/customers" className="text-sm text-[#475569] underline">
        &larr; Back to customers
      </Link>

      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold">{profile.customer.name}</h1>
            <p className="text-sm text-[#64748B] tabular-nums">{profile.customer.phone}</p>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-lg font-bold">{formatInr(profile.customer.spendPaise)}</p>
            <p className="text-xs text-[#64748B]">{profile.customer.paidCount} paid visits</p>
          </div>
        </div>

        <OwnerCustomerActions
          customerId={profile.customer.id}
          hasLogin={profile.customer.hasLogin}
          locked={profile.customer.locked}
        />
      </div>

      {/* Top 3 items by quantity, tie-broken by most recent paidAt (PRD §4.6). */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-2">
        <h2 className="text-sm font-semibold">Top 3 dishes ordered</h2>
        {profile.topItems.length === 0 ? (
          <p className="text-sm text-[#64748B]">No orders recorded yet.</p>
        ) : (
          <ol className="divide-y divide-[#F1F5F9] text-sm">
            {profile.topItems.map((item, idx) => (
              <li key={item.itemId} className="flex justify-between py-2">
                <span>
                  {idx + 1}. {item.name}
                </span>
                <span className="tabular-nums font-medium">{item.qty} ordered</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-2">
        <h2 className="text-sm font-semibold">Loyalty progress &amp; rewards</h2>
        {profile.loyalty.progress ? (
          <p className="text-sm">
            Active cycle:{" "}
            <strong>
              {profile.loyalty.progress.visitsCompleted}/{profile.loyalty.progress.visitsRequired}{" "}
              visits
            </strong>{" "}
            · {formatInr(profile.loyalty.progress.spendPaise)} spent (
            {profile.loyalty.progress.daysLeft}d left)
          </p>
        ) : (
          <p className="text-sm text-[#64748B]">No active cycle.</p>
        )}
        {profile.loyalty.allRewards.length > 0 && (
          <ul className="divide-y divide-[#F1F5F9] pt-2 text-xs">
            {profile.loyalty.allRewards.map((r) => (
              <li key={r.id} className="flex justify-between py-2 tabular-nums">
                <span>
                  {formatInr(r.amountPaise)} (min {formatInr(r.minBillPaise)})
                </span>
                <span className="uppercase font-medium text-[#475569]">{r.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-2">
        <h2 className="text-sm font-semibold">Recent paid bills</h2>
        <ul className="divide-y divide-[#F1F5F9] text-sm">
          {profile.recentBills.map((b) => (
            <li key={b.id} className="flex justify-between py-2 tabular-nums">
              <span>
                Bill #{b.number} · {b.businessDate ?? "—"} ({b.itemCount} items)
              </span>
              <span className="font-medium">{formatInr(b.totalPaise)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
