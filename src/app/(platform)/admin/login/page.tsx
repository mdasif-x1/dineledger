import { notFound } from "next/navigation";
import { requirePlatformAdminPageSession } from "@/platform/pageAuth";
import { AdminLoginForm } from "@/ui/AdminAuthForm";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const { isPlatformHost } = await requirePlatformAdminPageSession();
  if (!isPlatformHost) {
    notFound();
  }
  return <AdminLoginForm />;
}
