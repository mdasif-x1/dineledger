import { requirePageSession } from "@/platform/pageAuth";
import { StaffChangePasswordForm } from "@/ui/StaffAuthForms";

export const dynamic = "force-dynamic";

export default async function OwnerChangePasswordPage() {
  await requirePageSession({
    roles: ["owner"],
    loginPath: "/owner/login",
    allowWhenMustChangeSecret: true,
  });
  return <StaffChangePasswordForm loginPath="/owner/login" />;
}
