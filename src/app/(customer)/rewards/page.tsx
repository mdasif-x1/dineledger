import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { listPaidBillsForCustomer } from "@/modules/billing";
import { findCustomerByAuthUserId } from "@/modules/customers";
import { getCustomerLoyaltySnapshot } from "@/modules/loyalty";
import { requirePageSession } from "@/platform/pageAuth";
import { CustomerRewardsClient } from "@/ui/CustomerRewardsClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your rewards" };

export default async function CustomerRewardsPage() {
  const { tenant, session } = await requirePageSession({
    roles: ["customer"],
    loginPath: "/rewards/login",
    changeSecretPath: "/rewards/change-pin",
  });

  const customer = await findCustomerByAuthUserId(tenant.id, session.userId);
  if (!customer) {
    redirect("/rewards/login");
  }

  const [snapshot, history] = await Promise.all([
    getCustomerLoyaltySnapshot(tenant.id, customer.id),
    listPaidBillsForCustomer(tenant.id, customer.id, { limit: 25 }),
  ]);

  return (
    <CustomerRewardsClient
      initial={{
        customer: {
          name: customer.name,
          paidCount: customer.paidCount,
          redeemCode: customer.redeemCode,
        },
        campaignActive: snapshot.campaignActive,
        progress: snapshot.progress
          ? {
              visitsCompleted: snapshot.progress.visitsCompleted,
              visitsRequired: snapshot.progress.visitsRequired,
              spendPaise: snapshot.progress.spendPaise,
              daysLeft: snapshot.progress.daysLeft,
            }
          : null,
        usableRewards: snapshot.usableRewards,
        history: history.items.map((b) => ({
          id: b.id,
          number: b.number,
          businessDate: b.businessDate,
          paidAt: b.paidAt ? b.paidAt.toISOString() : null,
          subtotalPaise: b.subtotalPaise,
          discountPaise: b.discountPaise,
          totalPaise: b.totalPaise,
          items: b.items.map((i) => ({ name: i.name, qty: i.qty })),
        })),
      }}
    />
  );
}
