import { put, list, del } from "@vercel/blob";
import { createHash, randomBytes } from "node:crypto";
import { DEFAULT_SETTINGS, type Settings } from "./defaults";

// Storage layout in Vercel Blob. Files are never overwritten (new versions get new names),
// so there's no stale-cache risk.
//   settings/<stamp>.json            - branding + document types (latest wins)
//   brand/logo-<stamp>.<ext>         - uploaded logo
//   drivers/<driverId>/<stamp>.json  - driver profile (latest wins; {deleted:true} removes)
//   docs/<id>/meta.json              - created when the office sends a document
//   docs/<id>/original.<ext>         - the attached file (optional)
//   docs/<id>/viewed.json            - first time the driver opened the link
//   docs/<id>/signed.json            - signature details (+ driver statement)
//   docs/<id>/signed.pdf             - final signed PDF
// <id> is a 32-char random token and doubles as the driver's private link.

export type Driver = {
  id: string;
  name: string;
  phone: string;
  email?: string;
  truck?: string;
  hireDate?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
};

export type DocMeta = {
  id: string;
  driverId?: string;
  driverName: string;
  driverPhone: string;
  docTypeId?: string;
  title: string;
  category?: string;
  yearly?: boolean;
  ack?: string;
  askStatement?: boolean;
  statementPrompt?: string;
  eventDate?: string;
  notes?: string;
  sentBy?: string;
  fileName?: string;
  mime?: string;
  originalPath?: string;
  originalSha256?: string;
  createdAt: string;
  // v1 fields
  violationType?: string;
  violationDate?: string;
};

export type SignedInfo = {
  signerName: string;
  signedAt: string;
  statement?: string;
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

export function newId(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}
export function validId(id: string): boolean {
  return /^[A-Za-z0-9_-]{32}$/.test(id);
}
function stamp() {
  return `${String(Date.now()).padStart(15, "0")}-${randomBytes(3).toString("hex")}`;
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

/* ---------------- settings ---------------- */

export async function getSettings(): Promise<Settings> {
  try {
    const files = (await listAll("settings/")).sort((a, b) => b.pathname.localeCompare(a.pathname));
    if (!files.length) return DEFAULT_SETTINGS;
    const s = await fetchJson<Settings>(files[0].url);
    return {
      ...DEFAULT_SETTINGS,
      ...s,
      docTypes: s.docTypes?.length ? s.docTypes : DEFAULT_SETTINGS.docTypes,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(s: Settings) {
  await putJson(`settings/${stamp()}.json`, { ...s, updatedAt: new Date().toISOString() });
}

export async function saveLogo(data: Uint8Array, mime: string) {
  const ext = mime === "image/png" ? "png" : "jpg";
  const b = await putFile(`brand/logo-${stamp()}.${ext}`, data, mime);
  return b.url;
}

/* ---------------- drivers ---------------- */

export async function listDrivers(includeInactive = true): Promise<Driver[]> {
  const files = await listAll("drivers/");
  const latest = new Map<string, { pathname: string; url: string }>();
  for (const f of files) {
    const id = f.pathname.split("/")[1];
    const cur = latest.get(id);
    if (!cur || f.pathname > cur.pathname) latest.set(id, f);
  }
  const drivers = await Promise.all([...latest.values()].map((f) => fetchJson<Driver>(f.url)));
  return drivers
    .filter((d) => !d.deleted && (includeInactive || d.active))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getDriver(id: string): Promise<Driver | null> {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  const files = (await listAll(`drivers/${id}/`)).sort((a, b) => b.pathname.localeCompare(a.pathname));
  if (!files.length) return null;
  const d = await fetchJson<Driver>(files[0].url);
  return d.deleted ? null : d;
}

export async function saveDriver(input: Partial<Driver> & { name: string }): Promise<Driver> {
  const now = new Date().toISOString();
  const existing = input.id ? await getDriver(input.id) : null;
  const d: Driver = {
    id: existing?.id || newId(9),
    name: input.name.trim(),
    phone: (input.phone ?? existing?.phone ?? "").replace(/[^\d+]/g, ""),
    email: (input.email ?? existing?.email ?? "").trim() || undefined,
    truck: (input.truck ?? existing?.truck ?? "").trim() || undefined,
    hireDate: (input.hireDate ?? existing?.hireDate ?? "") || undefined,
    active: input.active ?? existing?.active ?? true,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  await putJson(`drivers/${d.id}/${stamp()}.json`, d);
  return d;
}

export async function deleteDriver(id: string) {
  const d = await getDriver(id);
  if (d) await putJson(`drivers/${id}/${stamp()}.json`, { ...d, deleted: true, updatedAt: new Date().toISOString() });
}

/* ---------------- documents ---------------- */

async function build(id: string, files: { pathname: string; url: string }[]): Promise<DocRecord | null> {
  const by = (name: string) => files.find((f) => f.pathname === `docs/${id}/${name}`);
  const metaBlob = by("meta.json");
  if (!metaBlob) return null;
  const [raw, viewed, signed] = await Promise.all([
    fetchJson<DocMeta>(metaBlob.url),
    by("viewed.json") ? fetchJson<{ at: string }>(by("viewed.json")!.url) : undefined,
    by("signed.json") ? fetchJson<SignedInfo>(by("signed.json")!.url) : undefined,
  ]);
  const meta: DocMeta = {
    ...raw,
    title: raw.title || raw.violationType || "Document",
    eventDate: raw.eventDate || raw.violationDate,
  };
  const original = meta.originalPath ? files.find((f) => f.pathname === meta.originalPath) : undefined;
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
