import { getSettings } from "@/lib/store";
import AdminNav from "./AdminNav";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  return (
    <div style={{ ["--brand" as any]: s.brandColor }}>
      <div className="topbar">
        <div className="brand-row">
          {s.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.logoUrl} alt="" className="topbar-logo" />
          )}
          <div className="brand">{s.companyName.toUpperCase()} <span>· SIGNUDOC</span></div>
        </div>
        <form method="post" action="/api/logout">
          <button className="btn sm secondary" type="submit">Log out</button>
        </form>
      </div>
      <AdminNav />
      {children}
    </div>
  );
}
