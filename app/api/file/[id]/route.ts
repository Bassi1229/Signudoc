import { getDoc } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/file/<id>?kind=original|signed[&download=1]
// The id is the private link token, so anyone with the driver's link can view their own document.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") === "signed" ? "signed" : "original";
  const doc = await getDoc(id);
  const src = doc?.urls[kind];
  if (!doc || !src) return new Response("Not found", { status: 404 });

  const r = await fetch(src, { cache: "no-store" });
  if (!r.ok) return new Response("Not found", { status: 404 });

  const safe = doc.driverName.replace(/[^A-Za-z0-9 _-]/g, "").trim().replace(/\s+/g, "_") || "driver";
  const name =
    kind === "signed"
      ? `Signed_Violation_${safe}_${doc.id.slice(0, 6)}.pdf`
      : (doc.fileName || "document").replace(/[^A-Za-z0-9._ -]/g, "_");
  const disp = url.searchParams.get("download") ? "attachment" : "inline";

  return new Response(r.body, {
    headers: {
      "Content-Type": kind === "signed" ? "application/pdf" : doc.mime || "application/octet-stream",
      "Content-Disposition": `${disp}; filename="${name}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
