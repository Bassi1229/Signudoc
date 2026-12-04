import { NextResponse } from "next/server";
import { listDrivers, saveDriver } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ drivers: await listDrivers() });
}

// Create or update (pass id to update)
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const name = String(b.name || "").trim();
  if (!name) return NextResponse.json({ error: "Enter the driver's name." }, { status: 400 });
  const d = await saveDriver({
    id: b.id || undefined,
    name: name.slice(0, 80),
    phone: String(b.phone || ""),
    email: String(b.email || "").slice(0, 120),
    truck: String(b.truck || "").slice(0, 40),
    hireDate: String(b.hireDate || ""),
    active: b.active === undefined ? true : !!b.active,
  });
  return NextResponse.json({ driver: d });
}
