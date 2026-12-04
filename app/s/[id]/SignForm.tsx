"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  id: string;
  company: string;
  officePhone?: string;
  driverName: string;
  title: string;
  eventDate?: string;
  notes?: string;
  hasFile: boolean;
  mime?: string;
  ack: string;
  askStatement: boolean;
  statementPrompt?: string;
  alreadySigned: boolean;
};

export default function SignForm(p: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const [name, setName] = useState(p.driverName);
  const [statement, setStatement] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(p.alreadySigned);

  const fileUrl = `/api/file/${p.id}`;
  const isPdf = p.mime === "application/pdf";
  let step = 1;

  useEffect(() => {
    if (!p.alreadySigned) fetch(`/api/sign/${p.id}`, { method: "PUT" }).catch(() => {});
  }, [p.id, p.alreadySigned]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const setup = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.max(window.devicePixelRatio || 1, 2);
      c.width = r.width * dpr;
      c.height = r.height * dpr;
      const ctx = c.getContext("2d")!;
      ctx.scale(dpr, dpr);
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0b1a3a";
      setHasInk(false);
    };
    setup();
    window.addEventListener("orientationchange", setup);
    return () => window.removeEventListener("orientationchange", setup);
  }, [done]);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = pos(e);
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.beginPath();
    ctx.arc(last.current.x, last.current.y, 1.2, 0, Math.PI * 2);
    ctx.fillStyle = "#0b1a3a";
    ctx.fill();
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || !last.current) return;
    const ctx = e.currentTarget.getContext("2d")!;
    const pt = pos(e);
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    last.current = pt;
    setHasInk(true);
  };
  const up = () => { drawing.current = false; last.current = null; };
  const clear = () => {
    const c = canvasRef.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
  };

  const submit = async () => {
    setError("");
    if (p.askStatement && !statement.trim()) return setError("Fill in the statement box (write NONE if nothing applies).");
    if (!agreed) return setError("Check the box to confirm.");
    if (name.trim().length < 2) return setError("Type your full name.");
    if (!hasInk) return setError("Sign with your finger in the box.");
    setBusy(true);
    try {
      const r = await fetch(`/api/sign/${p.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signerName: name.trim(),
          signature: canvasRef.current!.toDataURL("image/png"),
          agreed,
          statement: p.askStatement ? statement : undefined,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok && r.status !== 409) throw new Error(j.error || "Something went wrong. Try again.");
      setDone(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="card done">
        <div className="big">✅</div>
        <h1>Signed — thank you</h1>
        <p className="muted">{p.company} has received your signed copy. You can close this page.</p>
        <a className="btn secondary" href={`/api/file/${p.id}?kind=signed`} target="_blank">View my signed copy</a>
      </div>
    );
  }

  return (
    <>
      <div className="card">
        <div className="muted">Document for {p.driverName}</div>
        <h1 style={{ marginTop: 2 }}>{p.title}</h1>
        {p.eventDate && <div className="muted">Date: {p.eventDate}</div>}
        {p.notes && <p style={{ whiteSpace: "pre-wrap", marginBottom: 0 }}>{p.notes}</p>}
      </div>

      {p.hasFile && (
        <div className="card">
          <h2>{step++}. Review the document</h2>
          {isPdf ? (
            <>
              <a className="btn block secondary" href={fileUrl} target="_blank">📄 Open document</a>
              <object data={fileUrl} type="application/pdf" className="preview" style={{ marginTop: 12 }}>
                <p className="muted">Tap “Open document” above to read it.</p>
              </object>
            </>
          ) : (
            <a href={fileUrl} target="_blank">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fileUrl} alt="Document" className="preview-img" />
            </a>
          )}
        </div>
      )}

      {p.askStatement && (
        <div className="card">
          <h2>{step++}. Your statement</h2>
          {p.statementPrompt && <p className="muted" style={{ marginTop: 0 }}>{p.statementPrompt}</p>}
          <textarea
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            style={{ minHeight: 140 }}
            placeholder="Type here…"
          />
        </div>
      )}

      <div className="card">
        <h2>{step++}. Sign</h2>
        <label htmlFor="name">Your full name</label>
        <input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />

        <label>Sign with your finger</label>
        <canvas
          ref={canvasRef}
          className="sigpad"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={up}
        />
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
          <button className="btn sm secondary" type="button" onClick={clear}>Clear</button>
        </div>

        <label className="check">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>{p.ack} I agree my electronic signature is the same as signing by hand.</span>
        </label>

        {error && <div className="err">{error}</div>}
        <div style={{ marginTop: 14 }}>
          <button className="btn block accent" onClick={submit} disabled={busy}>
            {busy ? "Submitting…" : "Sign & send to office"}
          </button>
        </div>
        {p.officePhone && <p className="muted" style={{ textAlign: "center" }}>Questions? Call the office: <a href={`tel:${p.officePhone}`}>{p.officePhone}</a></p>}
      </div>
    </>
  );
}
