import { getSettings } from "@/lib/store";
import DriverFile from "./DriverFile";

export const dynamic = "force-dynamic";

export default async function DriverPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, s] = await Promise.all([params, getSettings()]);
  return <DriverFile id={id} company={s.companyName} />;
}
