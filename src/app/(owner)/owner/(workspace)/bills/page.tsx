import { listBillsPaginated } from "@/modules/billing";
import { requirePageSession } from "@/platform/pageAuth";
import { OwnerBillsClient } from "@/ui/OwnerBillsClient";

export const dynamic = "force-dynamic";

export default async function OwnerBillsPage() {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const [paidRes, voidedRes] = await Promise.all([
    listBillsPaginated(tenant.id, { status: "paid", limit: 50 }),
    listBillsPaginated(tenant.id, { status: "voided", limit: 50 }),
  ]);

  const mapRow = (b: (typeof paidRes.items)[number]) => ({
    id: b.id,
    number: b.number,
    status: b.status,
    subtotalPaise: b.subtotalPaise,
    discountPaise: b.discountPaise,
    totalPaise: b.totalPaise,
    businessDate: b.businessDate,
    paidAt: b.paidAt ? b.paidAt.toISOString() : null,
    voidReason: b.voidReason,
    tableLabel: b.tableLabel,
    items: b.items.map((i) => ({ name: i.name, qty: i.qty })),
  });

  return (
    <OwnerBillsClient
      initialPaid={paidRes.items.map(mapRow)}
      initialVoided={voidedRes.items.map(mapRow)}
    />
  );
}
