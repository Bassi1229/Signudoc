import { NextResponse } from "next/server";
import { getDoc, putFile, putJson, type SignedInfo } from "@/lib/store";
import { signDocument } from "@/lib/sign";
import { companyName } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST { signerName, signature: "data:image/png;base64,...", agreed: true }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getDoc(id);
  if (!doc) return NextResponse.json({ error: "This link is no longer valid." }, { status: 404 });
  if (doc.status === "signed") return NextResponse.json({ error: "Already signed." }, { status: 409 });

  const body = await req.json().catch(() => ({}));
  const signerName = String(body.signerName || "").trim().slice(0, 80);
  const sigData = String(body.signature || "");
  if (!body.agreed) return NextResponse.json({ error: "Check the box to confirm you reviewed the document." }, { status: 400 });
  if (signerName.length < 2) return NextResponse.json({ error: "Type your full name." }, { status: 400 });
  const m = sigData.match(/^data:image\/png;base64,(.+)$/);
  if (!m) return NextResponse.json({ error: "Please sign in the box." }, { status: 400 });
  const signaturePng = new Uint8Array(Buffer.from(m[1], "base64"));
  if (signaturePng.length < 500 || signaturePng.length > 1_500_000) {
    return NextResponse.json({ error: "Signature could not be read. Clear and sign again." }, { status: 400 });
  }

  const origRes = await fetch(doc.urls.original!, { cache: "no-store" });
  if (!origRes.ok) return NextResponse.json({ error: "Could not load the document." }, { status: 500 });
  const original = new Uint8Array(await origRes.arrayBuffer());

  const signedAt = new Date();
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || undefined;
  const userAgent = req.headers.get("user-agent") || undefined;

  const pdf = await signDocument({
    original,
    mime: doc.mime,
    signaturePng,
    signerName,
    docId: doc.id,
    driverName: doc.driverName,
    violationType: doc.violationType,
    violationDate: doc.violationDate,
    notes: doc.notes,
    companyName: companyName(),
    signedAt,
    ip,
    userAgent,
    originalSha256: doc.originalSha256,
  });

  // PDF first, then the marker, so "signed" status always has a PDF behind it.
  await putFile(`docs/${id}/signed.pdf`, pdf, "application/pdf");
  const info: SignedInfo = { signerName, signedAt: signedAt.toISOString(), ip, userAgent };
  await putJson(`docs/${id}/signed.json`, info);

  return NextResponse.json({ ok: true });
}

// PUT marks the link as opened by the driver (shows "Viewed" in the office list)
export async function PUT(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getDoc(id);
  if (doc && doc.status === "sent") await putJson(`docs/${id}/viewed.json`, { at: new Date().toISOString() });
  return NextResponse.json({ ok: true });
}
