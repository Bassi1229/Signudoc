import { put, list, del } from "@vercel/blob";
import { createHash, randomBytes } from "node:crypto";

// Storage layout in Vercel Blob (files are never overwritten, so there's no stale-cache risk):
//   docs/<id>/meta.json        - created when the office uploads
//   docs/<id>/original.<ext>   - the violation document
//   docs/<id>/viewed.json      - first time the driver opened the link
//   docs/<id>/signed.json      - signature details
//   docs/<id>/signed.pdf       - final signed PDF
// <id> is a 32-char random token and doubles as the driver's private link.

export type DocMeta = {
  id: string;
  driverName: string;
  driverPhone: string;
  violationType: string;
  violationDate?: string;
  notes?: string;
  fileName: string;
  mime: string;
  originalPath: string;
  originalSha256: string;
  createdAt: string;
};

export type SignedInfo = {
  signerName: string;
  signedAt: string;
  ip?: string;
  userAgent?: string;
};

export type DocRecord = DocMeta & {
  status: "sent" | "viewed" | "signed";
  viewedAt?: string;
  signed?: SignedInfo;
  urls: { original?: string; signed?: string };
};

const opts = { access: "public" as const, addRandomSuffix: false };

export function newId(): string {
  return randomBytes(24).toString("base64url");
}

export function validId(id: string): boolean {
  return /^[A-Za-z0-9_-]{32}$/.test(id);
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  return createHash("sha256").update(data).digest("hex");
}

export async function putJson(path: string, value: unknown) {
  return put(path, JSON.stringify(value), { ...opts, contentType: "application/json" });
}

export async function putFile(path: string, data: Uint8Array | Buffer, contentType: string) {
  return put(path, Buffer.from(data), { ...opts, contentType });
}

async function fetchJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`Blob fetch failed: ${r.status}`);
  return r.json() as Promise<T>;
}

async function listAll(prefix: string) {
  const blobs: { pathname: string; url: string }[] = [];
  let cursor: string | undefined;
  do {
    const res = await list({ prefix, cursor, limit: 1000 });
    blobs.push(...res.blobs);
    cursor = res.hasMore ? res.cursor : undefined;
  } while (cursor);
  return blobs;
}

async function build(id: string, files: { pathname: string; url: string }[]): Promise<DocRecord | null> {
  const by = (name: string) => files.find((f) => f.pathname === `docs/${id}/${name}`);
  const metaBlob = by("meta.json");
  if (!metaBlob) return null;
  const [meta, viewed, signed] = await Promise.all([
    fetchJson<DocMeta>(metaBlob.url),
    by("viewed.json") ? fetchJson<{ at: string }>(by("viewed.json")!.url) : undefined,
    by("signed.json") ? fetchJson<SignedInfo>(by("signed.json")!.url) : undefined,
  ]);
  const original = files.find((f) => f.pathname === meta.originalPath);
  const signedPdf = by("signed.pdf");
  return {
    ...meta,
    status: signed && signedPdf ? "signed" : viewed ? "viewed" : "sent",
    viewedAt: viewed?.at,
    signed,
    urls: { original: original?.url, signed: signedPdf?.url },
  };
}

export async function getDoc(id: string): Promise<DocRecord | null> {
  if (!validId(id)) return null;
  return build(id, await listAll(`docs/${id}/`));
}

export async function listDocs(): Promise<DocRecord[]> {
  const files = await listAll("docs/");
  const ids = new Set<string>();
  for (const f of files) {
    const m = f.pathname.match(/^docs\/([^/]+)\/meta\.json$/);
    if (m) ids.add(m[1]);
  }
  const docs = await Promise.all([...ids].map((id) => build(id, files)));
  return docs
    .filter((d): d is DocRecord => !!d)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteDoc(id: string) {
  if (!validId(id)) return;
  const files = await listAll(`docs/${id}/`);
  if (files.length) await del(files.map((f) => f.url));
}
