import { listBillsPaginated } from "@/modules/billing";
import { requirePageSession } from "@/platform/pageAuth";
import { StaffOpenBillsClient } from "@/ui/StaffOpenBillsClient";

export const dynamic = "force-dynamic";

export default async function StaffBillsPage() {
  const { tenant } = await requirePageSession({
    roles: ["staff", "owner"],
    loginPath: "/staff/login",
    changeSecretPath: "/staff/change-password",
  });
  const [openRes, paidRes] = await Promise.all([
    listBillsPaginated(tenant.id, { status: "open", limit: 50 }),
    listBillsPaginated(tenant.id, { status: "paid", limit: 25 }),
  ]);

  const serialize = (b: (typeof openRes.items)[number]) => ({
    id: b.id,
    number: b.number,
    tableLabel: b.tableLabel,
    status: b.status,
    subtotalPaise: b.subtotalPaise,
    totalPaise: b.totalPaise,
    version: b.version,
    customerId: b.customerId,
    businessDate: b.businessDate,
    createdAt: b.createdAt.toISOString(),
    items: b.items,
  });

  return (
    <StaffOpenBillsClient
      initialOpen={openRes.items.map(serialize)}
      initialPaid={paidRes.items.map(serialize)}
    />
  );
}
