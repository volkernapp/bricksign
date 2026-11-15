import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { getSessionUser, isSuperadmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SadminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/entrar?returnTo=/sadmin");
  const admin = await isSuperadmin(user);

  if (!admin) {
    // The activation screen renders its own full-page layout.
    return <>{children}</>;
  }

  return (
    <AppShell
      variant="sadmin"
      userName={user.name}
      userEmail={user.email}
      workspaceName="BrickSign"
      planName="Superadmin"
      isAdmin
    >
      {children}
    </AppShell>
  );
}
