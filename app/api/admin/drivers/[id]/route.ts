import { NextResponse } from "next/server";
import { deleteDriver } from "@/lib/store";

export const runtime = "nodejs";

// Removes the driver from the list. Their signed documents are kept.
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await deleteDriver(id);
  return NextResponse.json({ ok: true });
}
