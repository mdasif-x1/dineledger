import { StaffLoginForm } from "@/ui/StaffAuthForms";

export const dynamic = "force-dynamic";

export default function StaffLoginPage() {
  return (
    <StaffLoginForm
      area="staff"
      title="Staff sign in"
      subtitle="Use your mobile number and staff password to access billing."
    />
  );
}
