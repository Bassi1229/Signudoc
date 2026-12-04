import { NextResponse } from "next/server";
import { getDoc, getSettings, putFile, putJson, type SignedInfo } from "@/lib/store";
import { signDocument } from "@/lib/sign";
import { fillAck } from "@/lib/defaults";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST { signerName, signature: "data:image/png;base64,...", agreed: true, statement? }
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getDoc(id);
  if (!doc) return NextResponse.json({ error: "This link is no longer valid." }, { status: 404 });
  if (doc.status === "signed") return NextResponse.json({ error: "Already signed." }, { status: 409 });

  const body = await req.json().catch(() => ({}));
  const signerName = String(body.signerName || "").trim().slice(0, 80);
  const sigData = String(body.signature || "");
  const statement = doc.askStatement ? String(body.statement || "").trim().slice(0, 5000) : undefined;
  if (!body.agreed) return NextResponse.json({ error: "Check the box to confirm." }, { status: 400 });
  if (signerName.length < 2) return NextResponse.json({ error: "Type your full name." }, { status: 400 });
  if (doc.askStatement && !statement) return NextResponse.json({ error: "Fill in the statement box (write NONE if nothing applies)." }, { status: 400 });
  const m = sigData.match(/^data:image\/png;base64,(.+)$/);
  if (!m) return NextResponse.json({ error: "Please sign in the box." }, { status: 400 });
  const signaturePng = new Uint8Array(Buffer.from(m[1], "base64"));
  if (signaturePng.length < 500 || signaturePng.length > 1_500_000) {
    return NextResponse.json({ error: "Signature could not be read. Clear and sign again." }, { status: 400 });
  }

  const settings = await getSettings();
  let original: Uint8Array | undefined;
  if (doc.urls.original) {
    const r = await fetch(doc.urls.original, { cache: "no-store" });
    if (!r.ok) return NextResponse.json({ error: "Could not load the document." }, { status: 500 });
    original = new Uint8Array(await r.arrayBuffer());
  }
  let logo: { bytes: Uint8Array; mime: string } | undefined;
  if (settings.logoUrl) {
    const r = await fetch(settings.logoUrl, { cache: "no-store" }).catch(() => null);
    if (r?.ok) logo = { bytes: new Uint8Array(await r.arrayBuffer()), mime: settings.logoMime || "image/png" };
  }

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
    title: doc.title,
    category: doc.category,
    eventDate: doc.eventDate,
    notes: doc.notes,
    sentBy: doc.sentBy,
    ack: doc.ack || fillAck("I have received and reviewed this document from {company}.", settings.companyName),
    statementPrompt: doc.statementPrompt,
    statement,
    brand: {
      companyName: settings.companyName,
      address: settings.address,
      phone: settings.phone,
      color: settings.brandColor,
      logo,
    },
    signedAt,
    ip,
    userAgent,
    originalSha256: doc.originalSha256,
  });

  // PDF first, then the marker, so "signed" status always has a PDF behind it.
  await putFile(`docs/${id}/signed.pdf`, pdf, "application/pdf");
  const info: SignedInfo = { signerName, signedAt: signedAt.toISOString(), statement, ip, userAgent };
  await putJson(`docs/${id}/signed.json`, info);
  return NextResponse.json({ ok: true });
}

// PUT marks the link as opened by the driver (shows "Opened" in the office list)
export async function PUT(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getDoc(id);
  if (doc && doc.status === "sent") await putJson(`docs/${id}/viewed.json`, { at: new Date().toISOString() });
  return NextResponse.json({ ok: true });
}
