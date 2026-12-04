"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { DocRecord, Driver } from "@/lib/store";
import type { DueItem } from "@/lib/compliance";
import { copyText, DUE_LABEL, fmtDay, signLink } from "@/lib/client";
import { DocRow } from "../../AdminClient";

export default function DriverFile({ id, company }: { id: string; company: string }) {
  const [driver, setDriver] = useState<Driver | null | undefined>(undefined);
  const [docs, setDocs] = useState<DocRecord[]>([]);
  const [due, setDue] = useState<DueItem[]>([]);
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/docs", { cache: "no-store" });
    if (r.status === 401) return void (window.location.href = "/login");
    const j = await r.json();
    setDriver((j.drivers as Driver[]).find((d) => d.id === id) || null);
    setDocs((j.docs as DocRecord[]).filter((d) => d.driverId === id));
    setDue((j.due as DueItem[]).filter((d) => d.driverId === id));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const copy = async (d: DocRecord) => {
    if (await copyText(signLink(d.id))) { setToast("Link copied"); setTimeout(() => setToast(""), 2000); }
  };
  const remove = async (d: DocRecord) => {
    if (!confirm(`Delete "${d.title}"? This cannot be undone.`)) return;
    await fetch(`/api/admin/docs/${d.id}`, { method: "DELETE" });
    load();
  };

  if (driver === undefined) return <div className="wrap"><p className="muted">Loading…</p></div>;
  if (driver === null) return <div className="wrap"><div className="card">Driver not found. <Link href="/admin/drivers">Back to drivers</Link></div></div>;

  const signedCount = docs.filter((d) => d.status === "signed").length;

  return (
    <div className="wrap">
      <Link href="/admin/drivers" className="muted">← All drivers</Link>
      <div className="card" style={{ marginTop: 10 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div>
            <h1 style={{ margin: 0 }}>{driver.name}</h1>
            <div className="muted">
              {[driver.phone, driver.truck && `Truck #${driver.truck}`, driver.hireDate && `Hired ${fmtDay(driver.hireDate)}`, !driver.active && "Inactive"]
                .filter(Boolean).join(" · ")}
            </div>
          </div>
          <Link className="btn" href={`/admin?driver=${driver.id}`}>Send a document</Link>
        </div>
      </div>

      {due.length > 0 && (
        <div className="card">
          <h2>Yearly documents</h2>
          {due.map((d) => (
            <div className="due" key={d.typeId}>
              <div>
                <div className="title">{d.typeName}</div>
                <div className="muted">
                  {d.lastSigned ? `Last signed ${fmtDay(d.lastSigned)} · next due ${fmtDay(d.dueDate)}` : "Never signed"}
                  {d.pendingDocId ? " · sent, waiting on signature" : ""}
                </div>
              </div>
              <div className="row">
                <span className={`pill ${d.status}`}>{DUE_LABEL[d.status]}</span>
                {!d.pendingDocId && d.status !== "ok" && (
                  <Link className="btn sm" href={`/admin?driver=${driver.id}&type=${d.typeId}`}>Send</Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <h2>Document history ({docs.length} total, {signedCount} signed)</h2>
        {docs.length === 0 && <p className="muted">Nothing sent to this driver yet.</p>}
        {docs.map((d) => <DocRow key={d.id} d={d} company={company} onCopy={copy} onDelete={remove} />)}
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
