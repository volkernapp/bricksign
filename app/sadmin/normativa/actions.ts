"use server";

import { redirect } from "next/navigation";

import { requireSuperadmin } from "@/lib/auth";
import { checkNorms } from "@/lib/norm-watch";

export async function runNormCheckAction() {
  const user = await requireSuperadmin();
  const result = await checkNorms({ trigger: "manual", actor: user.email ?? "superadmin" });
  if (result.skipped) redirect("/sadmin/normativa?resultado=en_curso");
  redirect(`/sadmin/normativa?resultado=${result.status ?? (result.ok ? "ok" : "error")}`);
}
