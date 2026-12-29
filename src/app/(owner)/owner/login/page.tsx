import { StaffLoginForm } from "@/ui/StaffAuthForms";

export const dynamic = "force-dynamic";

export default function OwnerLoginPage() {
  return (
    <StaffLoginForm
      area="owner"
      title="Owner sign in"
      subtitle="Manage your menu, sales overview, rewards, staff, and website."
    />
  );
}
