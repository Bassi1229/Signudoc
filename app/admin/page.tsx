import AdminClient from "./AdminClient";
import { companyName } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default function AdminPage() {
  return <AdminClient company={companyName()} />;
}
