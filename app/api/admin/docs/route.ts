import { NextResponse } from "next/server";
import { listDocs, newId, putFile, putJson, sha256Hex, type DocMeta } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024; // Vercel function body limit is 4.5 MB
const EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

export async function GET() {
  return NextResponse.json({ docs: await listDocs() });
}

export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  const driverName = String(form.get("driverName") || "").trim();
  const driverPhone = String(form.get("driverPhone") || "").replace(/[^\d+]/g, "");
  const violationType = String(form.get("violationType") || "").trim();
  const violationDate = String(form.get("violationDate") || "").trim() || undefined;
  const notes = String(form.get("notes") || "").trim().slice(0, 1000) || undefined;

  if (!(file instanceof File) || file.size === 0) return bad("Attach the violation document.");
  if (!driverName) return bad("Enter the driver's name.");
  if (!violationType) return bad("Pick a violation type.");
  if (file.size > MAX_BYTES) return bad("File is over 4 MB. Scan at a lower resolution or split it.");
  const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
  if (!EXT[mime]) return bad("Upload a PDF, JPG or PNG. (iPhone HEIC photos: set Camera > Formats > Most Compatible.)");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const id = newId();
  const originalPath = `docs/${id}/original.${EXT[mime]}`;
  await putFile(originalPath, bytes, mime);

  const meta: DocMeta = {
    id,
    driverName,
    driverPhone,
    violationType,
    violationDate,
    notes,
    fileName: file.name || `violation.${EXT[mime]}`,
    mime,
    originalPath,
    originalSha256: await sha256Hex(bytes),
    createdAt: new Date().toISOString(),
  };
  await putJson(`docs/${id}/meta.json`, meta);
  return NextResponse.json({ id });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
