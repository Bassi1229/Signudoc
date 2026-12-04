import { companyName } from "@/lib/auth";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <div className="topbar">
        <div className="brand">{companyName().toUpperCase()} <span>· SIGNUDOC</span></div>
      </div>
      <div className="wrap narrow">
        <div className="card" style={{ marginTop: 40 }}>
          <h1>Office login</h1>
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
    </>
  );
}
