import { requirePageSession } from "@/platform/pageAuth";
import { StaffChangePasswordForm } from "@/ui/StaffAuthForms";

export const dynamic = "force-dynamic";

export default async function StaffChangePasswordPage() {
  await requirePageSession({
    roles: ["staff", "owner"],
    loginPath: "/staff/login",
    allowWhenMustChangeSecret: true,
  });
  return <StaffChangePasswordForm loginPath="/staff/login" />;
}
