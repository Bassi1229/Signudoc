import { NextResponse } from "next/server";
import {
  getDriver, getSettings, listDocs, listDrivers, newId, putFile, putJson, saveDriver, sha256Hex, type DocMeta,
} from "@/lib/store";
import { computeDue } from "@/lib/compliance";
import { fillAck } from "@/lib/defaults";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024; // Vercel function body limit is 4.5 MB
const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

// Everything the dashboard needs in one call
export async function GET() {
  const [docs, drivers, settings] = await Promise.all([listDocs(), listDrivers(), getSettings()]);
  return NextResponse.json({ docs, drivers, due: computeDue(drivers, docs, settings.docTypes) });
}

export async function POST(req: Request) {
  const form = await req.formData();
  const settings = await getSettings();
  const s = (k: string) => String(form.get(k) || "").trim();

  // Driver: existing (driverId) or new (driverName/driverPhone, saved to the list)
  let driver = s("driverId") ? await getDriver(s("driverId")) : null;
  if (!driver) {
    if (!s("driverName")) return bad("Pick a driver or enter a new driver's name.");
    driver = await saveDriver({ name: s("driverName"), phone: s("driverPhone") });
  }

  const type = settings.docTypes.find((t) => t.id === s("docTypeId"));
  if (!type) return bad("Pick a document type.");

  const file = form.get("file");
  const hasFile = file instanceof File && file.size > 0;
  if (!hasFile && !type.askStatement && !s("notes")) {
    return bad("Attach a document, or add notes explaining what the driver is signing.");
  }

  const id = newId();
  let fileFields: Partial<DocMeta> = {};
  if (hasFile) {
    const f = file as File;
    if (f.size > MAX_BYTES) return bad("File is over 4 MB. Scan at a lower resolution or split it.");
    const mime = f.type === "image/jpg" ? "image/jpeg" : f.type;
    if (!EXT[mime]) return bad("Upload a PDF, JPG or PNG.");
    const bytes = new Uint8Array(await f.arrayBuffer());
    const originalPath = `docs/${id}/original.${EXT[mime]}`;
    await putFile(originalPath, bytes, mime);
    fileFields = {
      fileName: f.name || `document.${EXT[mime]}`,
      mime,
      originalPath,
      originalSha256: await sha256Hex(bytes),
    };
  }

  const meta: DocMeta = {
    id,
    driverId: driver.id,
    driverName: driver.name,
    driverPhone: driver.phone,
    docTypeId: type.id,
    title: s("title") || type.name,
    category: type.category,
    yearly: type.yearly,
    ack: fillAck(type.ack, settings.companyName),
    askStatement: type.askStatement,
    statementPrompt: type.statementPrompt,
    eventDate: s("eventDate") || undefined,
    notes: s("notes").slice(0, 1500) || undefined,
    sentBy: s("sentBy").slice(0, 80) || undefined,
    ...fileFields,
    createdAt: new Date().toISOString(),
  };
  await putJson(`docs/${id}/meta.json`, meta);
  return NextResponse.json({ id });
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
