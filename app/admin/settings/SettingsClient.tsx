"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES, DEFAULT_DOC_TYPES, type DocType, type Settings } from "@/lib/defaults";
import { normalizeImage } from "@/lib/client";

export default function SettingsClient({ initial }: { initial: Settings }) {
  const router = useRouter();
  const [s, setS] = useState<Settings>(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [logoBusy, setLogoBusy] = useState(false);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2500); };

  const save = async () => {
    setSaving(true);
    setErr("");
    const r = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s),
    });
    const j = await r.json().catch(() => ({}));
    setSaving(false);
    if (!r.ok) return setErr(j.error || "Could not save.");
    setS(j);
    flash("Saved");
    router.refresh();
  };

  const uploadLogo = async (file: File) => {
    setLogoBusy(true);
    setErr("");
    try {
      const png = await normalizeImage(file, 800, "image/png");
      const fd = new FormData();
      fd.set("logo", png);
      const r = await fetch("/api/admin/settings/logo", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Upload failed.");
      setS({ ...s, logoUrl: j.logoUrl, logoMime: "image/png" });
      flash("Logo updated");
      router.refresh();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLogoBusy(false);
    }
  };

  const removeLogo = async () => {
    if (!confirm("Remove the logo?")) return;
    await fetch("/api/admin/settings/logo", { method: "DELETE" });
    setS({ ...s, logoUrl: undefined });
    router.refresh();
  };

  const updType = (id: string, patch: Partial<DocType>) =>
    setS({ ...s, docTypes: s.docTypes.map((t) => (t.id === id ? { ...t, ...patch } : t)) });

  const addType = () => {
    const id = `custom-${Date.now().toString(36)}`;
    setS({
      ...s,
      docTypes: [
        ...s.docTypes,
        { id, name: "New document type", category: "Other", yearly: false, askStatement: false, ack: "I have received and reviewed this document from {company}." },
      ],
    });
    setOpen(id);
  };

  const removeType = (t: DocType) => {
    if (!confirm(`Remove "${t.name}"? Documents already sent with this type are kept.`)) return;
    setS({ ...s, docTypes: s.docTypes.filter((x) => x.id !== t.id) });
  };

  const restoreDefaults = () => {
    const missing = DEFAULT_DOC_TYPES.filter((d) => !s.docTypes.some((t) => t.id === d.id));
    if (!missing.length) return flash("All built-in types are already here");
    setS({ ...s, docTypes: [...s.docTypes, ...missing] });
    flash(`Added back ${missing.length} built-in type(s) — click Save`);
  };

  return (
    <div className="wrap">
      <div className="card">
        <h2>Company & branding</h2>
        <p className="muted" style={{ marginTop: 0 }}>Shown on the driver's signing page and on every signed PDF.</p>
        <div className="logo-row">
          <div className="logo-box" style={{ borderColor: s.brandColor }}>
            {s.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.logoUrl} alt="Logo" />
            ) : (
              <span className="muted">No logo</span>
            )}
          </div>
          <div>
            <label className="btn secondary" style={{ display: "inline-flex" }}>
              {logoBusy ? "Uploading…" : s.logoUrl ? "Change logo" : "Upload logo"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,image/webp"
                hidden
                onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])}
              />
            </label>
            {s.logoUrl && <button className="btn sm danger" style={{ marginLeft: 8 }} onClick={removeLogo}>Remove</button>}
            <div className="muted" style={{ marginTop: 6 }}>PNG with a transparent background looks best. SVG and JPG also work.</div>
          </div>
        </div>
        <div className="grid2">
          <div><label>Company name</label><input type="text" value={s.companyName} onChange={(e) => setS({ ...s, companyName: e.target.value })} /></div>
          <div>
            <label>Brand color</label>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input type="color" value={s.brandColor} onChange={(e) => setS({ ...s, brandColor: e.target.value })} className="colorpick" />
              <input type="text" value={s.brandColor} onChange={(e) => setS({ ...s, brandColor: e.target.value })} />
            </div>
          </div>
          <div><label>Address (optional)</label><input type="text" value={s.address || ""} onChange={(e) => setS({ ...s, address: e.target.value })} placeholder="Kansas City, KS" /></div>
          <div><label>Office phone (optional)</label><input type="text" value={s.phone || ""} onChange={(e) => setS({ ...s, phone: e.target.value })} /></div>
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>Document types</h2>
          <div className="row">
            <button className="btn sm secondary" onClick={restoreDefaults}>Restore built-ins</button>
            <button className="btn sm" onClick={addType}>+ Add type</button>
          </div>
        </div>
        <p className="muted">
          The wording is what the driver agrees to and what prints on the signed PDF. Use <code>{"{company}"}</code> for your company name.
          <b> Yearly</b> types are tracked per driver and flagged when due.
        </p>
        {CATEGORIES.filter((c) => s.docTypes.some((t) => t.category === c)).map((c) => (
          <div key={c}>
            <div className="cat">{c}</div>
            {s.docTypes.filter((t) => t.category === c).map((t) => (
              <div className="typecard" key={t.id}>
                <button className="typehead" onClick={() => setOpen(open === t.id ? null : t.id)}>
                  <span><b>{t.name}</b>{t.yearly && <span className="pill due-soon" style={{ marginLeft: 8 }}>Yearly</span>}{t.askStatement && <span className="pill sent" style={{ marginLeft: 6 }}>Driver writes</span>}</span>
                  <span className="muted">{open === t.id ? "Close" : "Edit"}</span>
                </button>
                {open === t.id && (
                  <div className="typebody">
                    <div className="grid2">
                      <div><label>Name</label><input type="text" value={t.name} onChange={(e) => updType(t.id, { name: e.target.value })} /></div>
                      <div>
                        <label>Category</label>
                        <select value={t.category} onChange={(e) => updType(t.id, { category: e.target.value as DocType["category"] })}>
                          {CATEGORIES.map((x) => <option key={x}>{x}</option>)}
                        </select>
                      </div>
                    </div>
                    <label>What the driver agrees to</label>
                    <textarea value={t.ack} onChange={(e) => updType(t.id, { ack: e.target.value })} />
                    <label className="check"><input type="checkbox" checked={t.yearly} onChange={(e) => updType(t.id, { yearly: e.target.checked })} /><span>Renew every year (track due dates per driver)</span></label>
                    <label className="check"><input type="checkbox" checked={t.askStatement} onChange={(e) => updType(t.id, { askStatement: e.target.checked })} /><span>Driver writes a statement before signing</span></label>
                    {t.askStatement && (
                      <>
                        <label>Instructions for the driver's statement</label>
                        <textarea value={t.statementPrompt || ""} onChange={(e) => updType(t.id, { statementPrompt: e.target.value })} />
                      </>
                    )}
                    <div style={{ marginTop: 10 }}><button className="btn sm danger" onClick={() => removeType(t)}>Remove type</button></div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="savebar">
        {err && <span className="err" style={{ margin: 0 }}>{err}</span>}
        {msg && <span className="muted">{msg}</span>}
        <button className="btn accent" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save settings"}</button>
      </div>
    </div>
  );
}
