import { NextResponse } from "next/server";
import { deleteDoc } from "@/lib/store";

export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await deleteDoc(id);
  return NextResponse.json({ ok: true });
}
