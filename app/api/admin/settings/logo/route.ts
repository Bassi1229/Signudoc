import { NextResponse } from "next/server";
import { getSettings, saveLogo, saveSettings } from "@/lib/store";

export const runtime = "nodejs";

// The admin page converts any image (PNG/JPG/SVG/WebP) to PNG in the browser before upload.
export async function POST(req: Request) {
  const form = await req.formData();
  const file = form.get("logo");
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Choose an image." }, { status: 400 });
  if (file.size > 2 * 1024 * 1024) return NextResponse.json({ error: "Logo must be under 2 MB." }, { status: 400 });
  const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
  if (mime !== "image/png" && mime !== "image/jpeg") {
    return NextResponse.json({ error: "Logo must be PNG or JPG." }, { status: 400 });
  }
  const url = await saveLogo(new Uint8Array(await file.arrayBuffer()), mime);
  const s = await getSettings();
  await saveSettings({ ...s, logoUrl: url, logoMime: mime });
  return NextResponse.json({ logoUrl: url });
}

export async function DELETE() {
  const s = await getSettings();
  await saveSettings({ ...s, logoUrl: undefined, logoMime: undefined });
  return NextResponse.json({ ok: true });
}
