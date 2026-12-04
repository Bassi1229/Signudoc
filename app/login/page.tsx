import { getSettings } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [{ error }, s] = await Promise.all([searchParams, getSettings()]);
  return (
    <div style={{ ["--brand" as any]: s.brandColor }}>
      <div className="driver-head">
        {s.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.logoUrl} alt={s.companyName} className="driver-logo" />
        ) : (
          <div className="driver-company">{s.companyName}</div>
        )}
      </div>
      <div className="wrap narrow">
        <div className="card" style={{ marginTop: 30 }}>
          <h1>Signudoc office login</h1>
          <form method="post" action="/api/login">
            <label htmlFor="pw">Password</label>
            <input id="pw" name="password" type="password" autoFocus required />
            {error && <div className="err">Wrong password.</div>}
            <div style={{ marginTop: 16 }}>
              <button className="btn block" type="submit">Log in</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
