import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { getSessionUser, getTenantContext, isSuperadmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/entrar?returnTo=/app");
  const context = await getTenantContext();
  if (!context) redirect("/onboarding");
  const admin = await isSuperadmin(user);

  return (
    <AppShell
      variant="app"
      userName={user.name}
      userEmail={user.email}
      workspaceName={context.tenant.name}
      planName={context.plan.name}
      isAdmin={admin}
    >
      {children}
    </AppShell>
  );
}
