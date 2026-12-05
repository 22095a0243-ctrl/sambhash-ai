import AdminTokenForm from "@/components/admin/AdminTokenForm";

export default async function AdminResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <AdminTokenForm mode="reset" token={token} />;
}
