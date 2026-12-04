"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Driver } from "@/lib/store";
import type { DueItem } from "@/lib/compliance";

type Form = { id?: string; name: string; phone: string; email: string; truck: string; hireDate: string; active: boolean };
const EMPTY: Form = { name: "", phone: "", email: "", truck: "", hireDate: "", active: true };

export default function DriversPage() {
  const [drivers, setDrivers] = useState<Driver[] | null>(null);
  const [due, setDue] = useState<DueItem[]>([]);
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/docs", { cache: "no-store" });
    if (r.status === 401) return void (window.location.href = "/login");
    const j = await r.json();
    setDrivers(j.drivers);
    setDue(j.due);
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await fetch("/api/admin/drivers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setError(j.error || "Could not save.");
    setForm(EMPTY);
    setEditing(false);
    load();
  };

  const edit = (d: Driver) => {
    setForm({ id: d.id, name: d.name, phone: d.phone, email: d.email || "", truck: d.truck || "", hireDate: d.hireDate || "", active: d.active });
    setEditing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (d: Driver) => {
    if (!confirm(`Remove ${d.name} from the driver list? Their signed documents are kept.`)) return;
    await fetch(`/api/admin/drivers/${d.id}`, { method: "DELETE" });
    load();
  };

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: k === "active" ? e.target.checked : e.target.value });

  const needle = q.trim().toLowerCase();
  const list = (drivers || []).filter(
    (d) => (showInactive || d.active) && (!needle || d.name.toLowerCase().includes(needle) || (d.truck || "").includes(needle)),
  );
  const flags = (id: string) => {
    const mine = due.filter((x) => x.driverId === id);
    return {
      overdue: mine.filter((x) => x.status === "overdue").length,
      soon: mine.filter((x) => x.status === "due-soon").length,
      missing: mine.filter((x) => x.status === "missing").length,
    };
  };

  return (
    <div className="wrap">
      <div className="card">
        <h2>{editing ? `Edit ${form.name || "driver"}` : "Add a driver"}</h2>
        <form onSubmit={save}>
          <div className="grid2">
            <div><label>Name</label><input type="text" value={form.name} onChange={set("name")} required /></div>
            <div><label>Cell phone</label><input type="tel" value={form.phone} onChange={set("phone")} placeholder="(913) 555-0123" /></div>
            <div><label>Truck # (optional)</label><input type="text" value={form.truck} onChange={set("truck")} /></div>
            <div><label>Hire date (optional)</label><input type="date" value={form.hireDate} onChange={set("hireDate")} /></div>
            <div><label>Email (optional)</label><input type="text" value={form.email} onChange={set("email")} /></div>
            <div>
              <label>&nbsp;</label>
              <label className="check" style={{ margin: "8px 0" }}>
                <input type="checkbox" checked={form.active} onChange={set("active")} />
                <span>Active driver (tracked for yearly documents)</span>
              </label>
            </div>
          </div>
          {error && <div className="err">{error}</div>}
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add driver"}</button>
            {editing && <button type="button" className="btn secondary" onClick={() => { setForm(EMPTY); setEditing(false); }}>Cancel</button>}
          </div>
        </form>
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Drivers {drivers ? `(${list.length})` : ""}</h2>
          <label className="check" style={{ margin: 0, fontSize: 13 }}>
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            <span>Show inactive</span>
          </label>
        </div>
        <div className="filterbar" style={{ marginTop: 10 }}>
          <input type="text" placeholder="Search name or truck #" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {!drivers && <p className="muted">Loading…</p>}
        {drivers && list.length === 0 && <p className="muted">No drivers yet. Add one above, or they're added automatically when you send someone a document.</p>}
        {list.map((d) => {
          const f = flags(d.id);
          return (
            <div className="doc" key={d.id}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div className="row">
                  <Link className="title" href={`/admin/drivers/${d.id}`}>{d.name}</Link>
                  {!d.active && <span className="pill sent">Inactive</span>}
                  {f.overdue > 0 && <span className="pill overdue">{f.overdue} overdue</span>}
                  {f.soon > 0 && <span className="pill due-soon">{f.soon} due soon</span>}
                  {f.missing > 0 && <span className="pill missing">{f.missing} not on file</span>}
                </div>
                <div className="muted">{[d.phone, d.truck && `Truck #${d.truck}`].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="row">
                <Link className="btn sm" href={`/admin/drivers/${d.id}`}>File</Link>
                <button className="btn sm secondary" onClick={() => edit(d)}>Edit</button>
                <button className="btn sm danger" onClick={() => remove(d)}>Remove</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
