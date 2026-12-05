import AdminTokenForm from "@/components/admin/AdminTokenForm";

export default async function AdminInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <AdminTokenForm mode="invite" token={token} />;
}
