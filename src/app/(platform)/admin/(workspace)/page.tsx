import { notFound } from "next/navigation";
import { listAdminRestaurants } from "@/platform/admin";
import { requirePlatformAdminPageSession } from "@/platform/pageAuth";
import { AdminConsoleClient } from "@/ui/AdminConsoleClient";
import { UtilityShell } from "@/ui/UtilityShell";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const { isPlatformHost } = await requirePlatformAdminPageSession({ redirectToLogin: true });
  if (!isPlatformHost) {
    notFound();
  }
  const rows = await listAdminRestaurants({});

  return (
    <UtilityShell
      title="DineLedger Ops"
      subtitle="Platform Admin"
      navItems={[{ href: "/admin", label: "Restaurants" }]}
      logoutRedirect="/admin/login"
    >
      <AdminConsoleClient
        initial={rows.map((r) => ({
          id: r.id,
          name: r.name,
          domains: r.domains,
          status: r.status,
          isSampleDemo: r.isSampleDemo,
          plan: r.plan,
          paidUntil: r.paidUntil.toISOString(),
          graceDays: r.graceDays,
          billingState: r.billingState,
        }))}
      />
    </UtilityShell>
  );
}
