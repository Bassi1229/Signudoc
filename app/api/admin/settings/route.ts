import { NextResponse } from "next/server";
import { getSettings, saveSettings } from "@/lib/store";
import { CATEGORIES, type DocType } from "@/lib/defaults";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await getSettings());
}

// Saves company info + document types. Logo is handled by /api/admin/settings/logo.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const cur = await getSettings();

  const color = /^#[0-9a-f]{6}$/i.test(body.brandColor || "") ? body.brandColor : cur.brandColor;
  const types: DocType[] = Array.isArray(body.docTypes)
    ? body.docTypes
        .map((t: any, i: number): DocType => ({
          id: String(t.id || "").replace(/[^a-z0-9-]/gi, "").slice(0, 40) || `type-${Date.now()}-${i}`,
          name: String(t.name || "").trim().slice(0, 80),
          category: CATEGORIES.includes(t.category) ? t.category : "Other",
          ack: String(t.ack || "").trim().slice(0, 1500),
          yearly: !!t.yearly,
          askStatement: !!t.askStatement,
          statementPrompt: String(t.statementPrompt || "").trim().slice(0, 600) || undefined,
        }))
        .filter((t: DocType) => t.name && t.ack)
    : cur.docTypes;
  if (!types.length) return NextResponse.json({ error: "Keep at least one document type." }, { status: 400 });

  const next = {
    ...cur,
    companyName: String(body.companyName || cur.companyName).trim().slice(0, 80),
    address: String(body.address ?? cur.address ?? "").trim().slice(0, 160) || undefined,
    phone: String(body.phone ?? cur.phone ?? "").trim().slice(0, 40) || undefined,
    brandColor: color,
    docTypes: types,
  };
  await saveSettings(next);
  return NextResponse.json(next);
}
