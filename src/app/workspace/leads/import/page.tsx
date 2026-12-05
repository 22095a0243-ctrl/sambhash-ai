import { redirect } from "next/navigation";
import { getWorkspaceContext } from "@/lib/auth-workspace";
import LeadImportWizard from "@/components/workspace/LeadImportWizard";

export default async function LeadImportPage() {
  const context = await getWorkspaceContext();
  if (!context) redirect("/auth/signin");
  return <LeadImportWizard />;
}
