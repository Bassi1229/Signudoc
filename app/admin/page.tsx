import AdminClient from "./AdminClient";
import { getSettings } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ driver?: string; type?: string }>;
}) {
  const [s, sp] = await Promise.all([getSettings(), searchParams]);
  return (
    <AdminClient
      company={s.companyName}
      docTypes={s.docTypes}
      preDriver={sp.driver}
      preType={sp.type}
    />
  );
}
