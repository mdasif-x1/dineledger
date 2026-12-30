import type { ReactNode } from "react";
import { getBusinessDate } from "@/lib/time";
import { getRestaurantForTenant } from "@/modules/restaurant";
import { requirePageSession } from "@/platform/pageAuth";
import { StatusBanner, UtilityShell } from "@/ui/UtilityShell";

export const dynamic = "force-dynamic";

const OWNER_NAV = [
  { href: "/owner", label: "Overview" },
  { href: "/owner/menu", label: "Menu" },
  { href: "/owner/tables", label: "Tables & QR" },
  { href: "/owner/customers", label: "Customers" },
  { href: "/owner/bills", label: "Bills & voids" },
  { href: "/owner/rewards", label: "Rewards" },
  { href: "/owner/staff", label: "Staff" },
  { href: "/owner/site", label: "Website" },
  { href: "/owner/audit", label: "Activity log" },
  { href: "/owner/exports", label: "Exports" },
];

export default async function OwnerWorkspaceLayout({ children }: { children: ReactNode }) {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const restaurant = await getRestaurantForTenant(tenant.id);
  const inGrace =
    tenant.status === "active" &&
    restaurant &&
    getBusinessDate(restaurant.paidUntil) < getBusinessDate();

  const banner =
    tenant.status === "suspended" ? (
      <div className="mb-4">
        <StatusBanner
          tone="error"
          title="Subscription suspended"
          message="Billing and edits are paused. You can still view records and download CSV exports. Active loyalty deadlines will extend on resume."
        />
      </div>
    ) : inGrace ? (
      <div className="mb-4">
        <StatusBanner
          tone="warning"
          title="Subscription renewal due (grace period)"
          message="Please complete renewal via UPI and share the UTR with our team to avoid suspension."
        />
      </div>
    ) : undefined;

  return (
    <UtilityShell
      title={tenant.name}
      subtitle="Owner dashboard"
      navItems={OWNER_NAV}
      logoutRedirect="/owner/login"
      banner={banner}
    >
      {children}
    </UtilityShell>
  );
}
