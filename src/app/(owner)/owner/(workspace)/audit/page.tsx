import { listAuditLogs } from "@/platform/audit";
import { requirePageSession } from "@/platform/pageAuth";
import { OwnerAuditClient } from "@/ui/OwnerAuditClient";

export const dynamic = "force-dynamic";

export default async function OwnerAuditPage() {
  const { tenant } = await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    changeSecretPath: "/owner/change-password",
  });
  const res = await listAuditLogs(tenant.id, { limit: 25 });
  return (
    <OwnerAuditClient
      initialItems={res.items.map((a) => ({
        id: a.id,
        actorId: a.actorId,
        role: a.role,
        action: a.action,
        targetId: a.targetId,
        flags: a.flags,
        requestId: a.requestId,
        at: a.at instanceof Date ? a.at.toISOString() : String(a.at),
      }))}
      initialCursor={res.nextCursor}
    />
  );
}
