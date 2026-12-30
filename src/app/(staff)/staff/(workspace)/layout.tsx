import type { ReactNode } from "react";
import { requirePageSession } from "@/platform/pageAuth";
import { StatusBanner, UtilityShell } from "@/ui/UtilityShell";

export const dynamic = "force-dynamic";

const STAFF_NAV = [
  { href: "/staff", label: "New bill" },
  { href: "/staff/orders", label: "QR orders" },
  { href: "/staff/bills", label: "Open bills" },
  { href: "/staff/lookup", label: "Lookup" },
  { href: "/staff/today", label: "Today" },
];

export default async function StaffWorkspaceLayout({ children }: { children: ReactNode }) {
  const { tenant } = await requirePageSession({
    roles: ["staff", "owner"],
    loginPath: "/staff/login",
    changeSecretPath: "/staff/change-password",
  });

  return (
    <UtilityShell
      title={tenant.name}
      subtitle="Staff counter"
      navItems={STAFF_NAV}
      logoutRedirect="/staff/login"
      banner={
        tenant.status === "suspended" ? (
          <div className="mb-4">
            <StatusBanner
              tone="warning"
              title="Account suspended"
              message="New bills and changes are paused. Contact the restaurant owner."
            />
          </div>
        ) : undefined
      }
    >
      {children}
    </UtilityShell>
  );
}
