"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { DocRecord, Driver } from "@/lib/store";
import type { DocType } from "@/lib/defaults";
import type { DueItem } from "@/lib/compliance";
import { copyText, DUE_LABEL, fmt, fmtDay, normalizeImage, signLink, smsHref } from "@/lib/client";

type Props = { company: string; docTypes: DocType[]; preDriver?: string; preType?: string };
type StatusFilter = "all" | "pending" | "signed";

export default function AdminClient({ company, docTypes, preDriver, preType }: Props) {
  const [docs, setDocs] = useState<DocRecord[] | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [due, setDue] = useState<DueItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState("");
  const [q, setQ] = useState("");
  const [showAllDue, setShowAllDue] = useState(false);
  const [justCreated, setJustCreated] = useState<string | null>(null);

  // send form state
  const [driverId, setDriverId] = useState(preDriver || "");
  const [typeId, setTypeId] = useState(preType || "");
  const formRef = useRef<HTMLFormElement>(null);
  const type = docTypes.find((t) => t.id === typeId);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/docs", { cache: "no-store" });
    if (r.status === 401) return void (window.location.href = "/login");
    const j = await r.json();
    setDocs(j.docs);
    setDrivers(j.drivers);
    setDue(j.due);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (preDriver || preType) formRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [preDriver, preType]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  const copy = async (d: DocRecord) => {
    if (await copyText(signLink(d.id))) flash("Link copied");
  };

  const remove = async (d: DocRecord) => {
    if (!confirm(`Delete "${d.title}" for ${d.driverName}? This cannot be undone.`)) return;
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
      if (file instanceof File && file.size && file.type.startsWith("image/")) fd.set("file", await normalizeImage(file));
      const r = await fetch("/api/admin/docs", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || (r.status === 413 ? "File is too large (max 4 MB)." : "Upload failed."));
      formRef.current?.reset();
      setDriverId("");
      setTypeId("");
      setJustCreated(j.id);
      await load();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startSend = (drv: string, t: string) => {
    setDriverId(drv);
    setTypeId(t);
    formRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (docs || []).filter(
      (d) =>
        (status === "all" || (status === "signed" ? d.status === "signed" : d.status !== "signed")) &&
        (!typeFilter || d.docTypeId === typeFilter) &&
        (!needle || d.driverName.toLowerCase().includes(needle) || d.title.toLowerCase().includes(needle)),
    );
  }, [docs, status, typeFilter, q]);

  const attention = due.filter((d) => d.status !== "ok");
  const dueShown = showAllDue ? attention : attention.slice(0, 6);
  const counts = {
    overdue: due.filter((d) => d.status === "overdue").length,
    soon: due.filter((d) => d.status === "due-soon").length,
    missing: due.filter((d) => d.status === "missing").length,
    waiting: (docs || []).filter((d) => d.status !== "signed").length,
  };
  const created = justCreated ? docs?.find((d) => d.id === justCreated) : undefined;
  const categories = [...new Set(docTypes.map((t) => t.category))];

  return (
    <div className="wrap">
      <div className="stats">
        <div className="stat"><b>{counts.waiting}</b><span>Waiting on driver</span></div>
        <div className={`stat ${counts.overdue ? "bad" : ""}`}><b>{counts.overdue}</b><span>Yearly overdue</span></div>
        <div className={`stat ${counts.soon ? "warn" : ""}`}><b>{counts.soon}</b><span>Due in 30 days</span></div>
        <div className="stat"><b>{counts.missing}</b><span>Yearly not on file</span></div>
      </div>

      {created && (
        <div className="card highlight">
          <h2>Ready to send to {created.driverName}</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Tap <b>Text driver</b> on your phone to open Messages with the link filled in, or copy the link.
          </p>
          <div className="row">
            {created.driverPhone && (
              <a className="btn accent" href={smsHref(created.driverPhone, created.driverName, created.title, created.id, company)}>Text driver</a>
            )}
            <button className="btn secondary" onClick={() => copy(created)}>Copy link</button>
            <button className="btn secondary" onClick={() => setJustCreated(null)}>Done</button>
          </div>
        </div>
      )}

      {attention.length > 0 && (
        <div className="card">
          <h2>Yearly documents needing attention</h2>
          {dueShown.map((d) => (
            <div className="due" key={d.driverId + d.typeId}>
              <div>
                <Link href={`/admin/drivers/${d.driverId}`} className="title">{d.driverName}</Link>
                <div className="muted">
                  {d.typeName}
                  {d.dueDate ? ` · due ${fmtDay(d.dueDate)}` : ""}
                  {d.pendingDocId ? " · sent, waiting on signature" : ""}
                </div>
              </div>
              <div className="row">
                <span className={`pill ${d.status}`}>{DUE_LABEL[d.status]}</span>
                {!d.pendingDocId && <button className="btn sm" onClick={() => startSend(d.driverId, d.typeId)}>Send</button>}
              </div>
            </div>
          ))}
          {attention.length > 6 && (
            <button className="linkbtn" onClick={() => setShowAllDue(!showAllDue)}>
              {showAllDue ? "Show fewer" : `Show all ${attention.length}`}
            </button>
          )}
        </div>
      )}

      <div className="card">
        <h2>Send a document for signature</h2>
        <form ref={formRef} onSubmit={submit}>
          <div className="grid2">
            <div>
              <label htmlFor="driverId">Driver</label>
              <select id="driverId" name="driverId" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                <option value="">+ New driver…</option>
                {drivers.filter((d) => d.active).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}{d.truck ? ` (#${d.truck})` : ""}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="docTypeId">Document type</label>
              <select id="docTypeId" name="docTypeId" required value={typeId} onChange={(e) => setTypeId(e.target.value)}>
                <option value="" disabled>Choose…</option>
                {categories.map((c) => (
                  <optgroup key={c} label={c}>
                    {docTypes.filter((t) => t.category === c).map((t) => (
                      <option key={t.id} value={t.id}>{t.name}{t.yearly ? " (yearly)" : ""}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            {!driverId && (
              <>
                <div>
                  <label htmlFor="driverName">New driver name</label>
                  <input id="driverName" name="driverName" type="text" required autoComplete="off" />
                </div>
                <div>
                  <label htmlFor="driverPhone">Driver cell phone</label>
                  <input id="driverPhone" name="driverPhone" type="tel" placeholder="(913) 555-0123" />
                </div>
              </>
            )}
            <div>
              <label htmlFor="title">Title (optional)</label>
              <input id="title" name="title" type="text" placeholder={type?.name || "Defaults to the document type"} />
            </div>
            <div>
              <label htmlFor="eventDate">Date of event (optional)</label>
              <input id="eventDate" name="eventDate" type="date" />
            </div>
          </div>

          {type && (
            <div className="typehint">
              <b>Driver will agree to:</b> {type.ack.replaceAll("{company}", company)}
              {type.askStatement && <div style={{ marginTop: 6 }}><b>Driver will write:</b> {type.statementPrompt}</div>}
            </div>
          )}

          <label htmlFor="notes">Notes for the driver (optional)</label>
          <textarea id="notes" name="notes" placeholder="e.g. 11-hour driving limit exceeded by 25 min on 12/2" />
          <div className="grid2">
            <div>
              <label htmlFor="file">Attach document (PDF or photo){type?.askStatement ? " — optional" : ""}</label>
              <input id="file" name="file" type="file" accept="application/pdf,image/*" />
            </div>
            <div>
              <label htmlFor="sentBy">Sent / reviewed by (optional)</label>
              <input id="sentBy" name="sentBy" type="text" placeholder="e.g. Taap Bassi, Safety" />
            </div>
          </div>
          {error && <div className="err">{error}</div>}
          <div style={{ marginTop: 16 }}>
            <button className="btn" type="submit" disabled={busy}>{busy ? "Uploading…" : "Create & get link"}</button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>Documents</h2>
          <button className="btn sm secondary" onClick={load}>Refresh</button>
        </div>
        <div className="filterbar">
          <input type="text" placeholder="Search driver or title" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All types</option>
            {docTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div className="filters">
          {(["all", "pending", "signed"] as StatusFilter[]).map((f) => (
            <button key={f} className={status === f ? "on" : ""} onClick={() => setStatus(f)}>
              {f === "all" ? "All" : f === "pending" ? "Waiting on driver" : "Signed"}
            </button>
          ))}
        </div>

        {!docs && <p className="muted">Loading…</p>}
        {docs && shown.length === 0 && <p className="muted">Nothing here yet.</p>}
        {shown.map((d) => <DocRow key={d.id} d={d} company={company} onCopy={copy} onDelete={remove} />)}
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

export function DocRow({
  d, company, onCopy, onDelete,
}: {
  d: DocRecord; company: string; onCopy: (d: DocRecord) => void; onDelete: (d: DocRecord) => void;
}) {
  return (
    <div className="doc">
      <div style={{ minWidth: 220, flex: 1 }}>
        <div className="row">
          {d.driverId ? (
            <Link href={`/admin/drivers/${d.driverId}`} className="title">{d.driverName}</Link>
          ) : (
            <span className="title">{d.driverName}</span>
          )}
          <span className={`pill ${d.status}`}>{d.status === "sent" ? "Not opened" : d.status === "viewed" ? "Opened" : "Signed"}</span>
        </div>
        <div>{d.title}{d.eventDate ? ` · ${fmtDay(d.eventDate)}` : ""}{d.category ? <span className="muted"> · {d.category}</span> : null}</div>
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
            {d.driverPhone && <a className="btn sm accent" href={smsHref(d.driverPhone, d.driverName, d.title, d.id, company)}>Text driver</a>}
            <button className="btn sm secondary" onClick={() => onCopy(d)}>Copy link</button>
            {d.urls.original && <a className="btn sm secondary" href={`/api/file/${d.id}`} target="_blank">Original</a>}
          </>
        )}
        <button className="btn sm danger" onClick={() => onDelete(d)}>Delete</button>
      </div>
    </div>
  );
}
