"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DocRecord } from "@/lib/store";

const TYPES = [
  "Hours of Service (HOS)",
  "Speeding",
  "Roadside Inspection / DOT",
  "Hard Braking / Unsafe Driving",
  "Accident / Incident",
  "Equipment / Pre-trip",
  "Logbook / ELD",
  "Other",
];

type Filter = "all" | "pending" | "signed";

export default function AdminClient({ company }: { company: string }) {
  const [docs, setDocs] = useState<DocRecord[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [justCreated, setJustCreated] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/docs", { cache: "no-store" });
    if (r.status === 401) return (window.location.href = "/login");
    const j = await r.json();
    setDocs(j.docs);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  const link = (id: string) => `${window.location.origin}/s/${id}`;

  const smsHref = (d: DocRecord) => {
    const first = d.driverName.split(" ")[0];
    const msg =
      `Hi ${first}, ${company} needs you to review and sign a violation notice (${d.violationType}). ` +
      `Open this link on your phone to sign: ${link(d.id)}`;
    // "?&body=" works on both iPhone and Android
    return `sms:${d.driverPhone}?&body=${encodeURIComponent(msg)}`;
  };

  const copy = async (d: DocRecord) => {
    try {
      await navigator.clipboard.writeText(link(d.id));
      flash("Link copied");
    } catch {
      prompt("Copy this link:", link(d.id));
    }
  };

  const remove = async (d: DocRecord) => {
    if (!confirm(`Delete the ${d.violationType} document for ${d.driverName}? This cannot be undone.`)) return;
    await fetch(`/api/admin/docs/${d.id}`, { method: "DELETE" });
    flash("Deleted");
    load();
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const fd = new FormData(e.currentTarget);
      const file = fd.get("file");
      if (file instanceof File && file.type.startsWith("image/")) {
        fd.set("file", await normalizePhoto(file));
      }
      const r = await fetch("/api/admin/docs", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || (r.status === 413 ? "File is too large (max 4 MB)." : "Upload failed."));
      formRef.current?.reset();
      setJustCreated(j.id);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const shown = (docs || []).filter((d) =>
    filter === "all" ? true : filter === "signed" ? d.status === "signed" : d.status !== "signed",
  );
  const created = justCreated && docs?.find((d) => d.id === justCreated);

  return (
    <>
      <div className="topbar">
        <div className="brand">{company.toUpperCase()} <span>· SIGNUDOC</span></div>
        <form method="post" action="/api/logout">
          <button className="btn sm secondary" type="submit">Log out</button>
        </form>
      </div>

      <div className="wrap">
        {created && (
          <div className="card" style={{ borderColor: "#e8a317" }}>
            <h2>Ready to send to {created.driverName}</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Tap <b>Text driver</b> on your phone to open Messages with the link filled in, or copy the link.
            </p>
            <div className="row">
              {created.driverPhone && <a className="btn accent" href={smsHref(created)}>Text driver</a>}
              <button className="btn secondary" onClick={() => copy(created)}>Copy link</button>
              <button className="btn secondary" onClick={() => setJustCreated(null)}>Done</button>
            </div>
          </div>
        )}

        <div className="card">
          <h2>New violation for signature</h2>
          <form ref={formRef} onSubmit={submit}>
            <div className="grid2">
              <div>
                <label htmlFor="driverName">Driver name</label>
                <input id="driverName" name="driverName" type="text" required autoComplete="off" />
              </div>
              <div>
                <label htmlFor="driverPhone">Driver cell phone</label>
                <input id="driverPhone" name="driverPhone" type="tel" placeholder="(913) 555-0123" />
              </div>
              <div>
                <label htmlFor="violationType">Violation type</label>
                <select id="violationType" name="violationType" required defaultValue="">
                  <option value="" disabled>Choose…</option>
                  {TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="violationDate">Violation date</label>
                <input id="violationDate" name="violationDate" type="date" />
              </div>
            </div>
            <label htmlFor="notes">Notes for the driver (optional)</label>
            <textarea id="notes" name="notes" placeholder="e.g. 11-hour driving limit exceeded by 25 min on 12/2" />
            <label htmlFor="file">Violation document (PDF or photo — on a phone you can snap it with the camera)</label>
            <input id="file" name="file" type="file" accept="application/pdf,image/*" required />
            {error && <div className="err">{error}</div>}
            <div style={{ marginTop: 16 }}>
              <button className="btn" type="submit" disabled={busy}>{busy ? "Uploading…" : "Upload & get link"}</button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
            <h2 style={{ margin: 0 }}>Documents</h2>
            <button className="btn sm secondary" onClick={load}>Refresh</button>
          </div>
          <div className="filters">
            {(["all", "pending", "signed"] as Filter[]).map((f) => (
              <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : f === "pending" ? "Waiting on driver" : "Signed"}
              </button>
            ))}
          </div>

          {!docs && <p className="muted">Loading…</p>}
          {docs && shown.length === 0 && <p className="muted">Nothing here yet.</p>}

          {shown.map((d) => (
            <div className="doc" key={d.id}>
              <div style={{ minWidth: 220, flex: 1 }}>
                <div className="row">
                  <span className="title">{d.driverName}</span>
                  <span className={`pill ${d.status}`}>{d.status === "sent" ? "Not opened" : d.status}</span>
                </div>
                <div>{d.violationType}{d.violationDate ? ` · ${fmtDate(d.violationDate)}` : ""}</div>
                <div className="muted">
                  Sent {fmt(d.createdAt)}
                  {d.viewedAt && d.status !== "signed" ? ` · Opened ${fmt(d.viewedAt)}` : ""}
                  {d.signed ? ` · Signed ${fmt(d.signed.signedAt)} as “${d.signed.signerName}”` : ""}
                </div>
              </div>
              <div className="row">
                {d.status === "signed" ? (
                  <>
                    <a className="btn sm" href={`/api/file/${d.id}?kind=signed`} target="_blank">View signed PDF</a>
                    <a className="btn sm secondary" href={`/api/file/${d.id}?kind=signed&download=1`}>Download</a>
                  </>
                ) : (
                  <>
                    {d.driverPhone && <a className="btn sm accent" href={smsHref(d)}>Text driver</a>}
                    <button className="btn sm secondary" onClick={() => copy(d)}>Copy link</button>
                    <a className="btn sm secondary" href={`/api/file/${d.id}`} target="_blank">Original</a>
                  </>
                )}
                <button className="btn sm danger" onClick={() => remove(d)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}

// Phone photos: apply EXIF rotation and shrink to keep under the 4 MB upload limit.
async function normalizePhoto(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const max = 2200;
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
function fmtDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
