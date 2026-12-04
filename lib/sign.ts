import { PDFDocument, PDFPage, PDFFont, StandardFonts, rgb, type RGB } from "pdf-lib";

export type Brand = {
  companyName: string;
  address?: string;
  phone?: string;
  color: string; // hex
  logo?: { bytes: Uint8Array; mime: string };
};

export type SignInput = {
  original?: Uint8Array; // optional: a document can be statement/acknowledgment only
  mime?: string; // application/pdf, image/jpeg, image/png
  signaturePng: Uint8Array;
  signerName: string;
  docId: string;
  driverName: string;
  title: string;
  category?: string;
  eventDate?: string;
  notes?: string;
  sentBy?: string;
  ack: string;
  statementPrompt?: string;
  statement?: string;
  brand: Brand;
  signedAt: Date;
  ip?: string;
  userAgent?: string;
  originalSha256?: string;
};

const LETTER: [number, number] = [612, 792];

// Standard PDF fonts only support WinAnsi characters.
export function clean(s: string | undefined | null): string {
  return (s ?? "")
    .normalize("NFKD")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\r/g, "")
    .replace(/[^\x20-\x7E\n]/g, "")
    .trim();
}

export function formatCentral(d: Date): string {
  return (
    d.toLocaleString("en-US", {
      timeZone: "America/Chicago",
      year: "numeric", month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit", second: "2-digit",
    }) + " CT"
  );
}

export function hexToRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x0f2140;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      if (!word) continue;
      // hard-break very long words
      let w = word;
      while (font.widthOfTextAtSize(w, size) > maxWidth) {
        let i = w.length;
        while (i > 1 && font.widthOfTextAtSize(w.slice(0, i), size) > maxWidth) i--;
        if (line) { out.push(line); line = ""; }
        out.push(w.slice(0, i));
        w = w.slice(i);
      }
      const test = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) > maxWidth && line) {
        out.push(line);
        line = w;
      } else line = test;
    }
    out.push(line);
  }
  return out;
}

async function loadBase(input: SignInput): Promise<{ pdf: PDFDocument; originalPages: number }> {
  if (!input.original || !input.mime) {
    return { pdf: await PDFDocument.create(), originalPages: 0 };
  }
  if (input.mime === "application/pdf") {
    const pdf = await PDFDocument.load(input.original, { ignoreEncryption: true });
    return { pdf, originalPages: pdf.getPageCount() };
  }
  const pdf = await PDFDocument.create();
  const img = input.mime === "image/png" ? await pdf.embedPng(input.original) : await pdf.embedJpg(input.original);
  const page = pdf.addPage(LETTER);
  const margin = 36;
  const s = Math.min((LETTER[0] - margin * 2) / img.width, (LETTER[1] - margin * 2 - 20) / img.height, 1);
  const w = img.width * s, h = img.height * s;
  page.drawImage(img, { x: (LETTER[0] - w) / 2, y: LETTER[1] - margin - h, width: w, height: h });
  return { pdf, originalPages: 1 };
}

/** Signed PDF = original pages stamped in the footer + branded signature certificate page(s). */
export async function signDocument(input: SignInput): Promise<Uint8Array> {
  const { pdf, originalPages } = await loadBase(input);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const sig = await pdf.embedPng(input.signaturePng);
  let logo: Awaited<ReturnType<PDFDocument["embedPng"]>> | undefined;
  if (input.brand.logo) {
    try {
      logo = input.brand.logo.mime === "image/png"
        ? await pdf.embedPng(input.brand.logo.bytes)
        : await pdf.embedJpg(input.brand.logo.bytes);
    } catch { logo = undefined; }
  }

  const brand = hexToRgb(input.brand.color);
  const ink = rgb(0.09, 0.13, 0.23);
  const gray = rgb(0.38, 0.41, 0.48);
  const line = rgb(0.84, 0.86, 0.9);
  const company = clean(input.brand.companyName);
  const signer = clean(input.signerName);
  const when = formatCentral(input.signedAt);
  const shortId = input.docId.slice(0, 10);

  // Footer stamp on original pages
  pdf.getPages().slice(0, originalPages).forEach((p: PDFPage, i: number) => {
    const { width } = p.getSize();
    const text = `Signed electronically by ${signer} on ${when}  |  ${company}  |  Ref ${shortId}  |  Page ${i + 1} of ${originalPages}`;
    const size = 7;
    const tw = font.widthOfTextAtSize(text, size);
    p.drawRectangle({ x: 0, y: 0, width, height: 14, color: rgb(1, 1, 1), opacity: 0.85 });
    p.drawText(text, { x: Math.max(8, (width - tw) / 2), y: 4, size, font, color: gray });
  });

  // ---- certificate page(s) ----
  const [W, H] = LETTER;
  const L = 54, R = W - 54, CW = R - L;
  let page = pdf.addPage(LETTER);
  let y = 0;

  const header = (p: PDFPage) => {
    let x = L;
    if (logo) {
      const s = Math.min(150 / logo.width, 46 / logo.height);
      p.drawImage(logo, { x: L, y: H - 40 - logo.height * s, width: logo.width * s, height: logo.height * s });
      x = L + logo.width * s + 14;
    }
    p.drawText(company, { x, y: H - 56, size: logo ? 14 : 18, font: bold, color: ink });
    const contact = [clean(input.brand.address), clean(input.brand.phone)].filter(Boolean).join("  |  ");
    if (contact) p.drawText(contact, { x, y: H - 70, size: 8.5, font, color: gray });
    p.drawRectangle({ x: 0, y: H - 96, width: W, height: 4, color: brand });
    return H - 126;
  };
  const footer = (p: PDFPage) => {
    p.drawText(`${company} - Signature certificate - Ref ${input.docId}`, { x: L, y: 26, size: 7.5, font, color: gray });
  };
  const ensure = (need: number) => {
    if (y - need < 60) {
      footer(page);
      page = pdf.addPage(LETTER);
      y = header(page);
    }
  };
  const text = (t: string, size: number, f: PDFFont, color: RGB, gap = 4) => {
    for (const ln of wrap(clean(t), f, size, CW)) {
      ensure(size + gap);
      page.drawText(ln, { x: L, y, size, font: f, color });
      y -= size + gap;
    }
  };

  y = header(page);
  page.drawText(clean(input.title).toUpperCase(), { x: L, y, size: 15, font: bold, color: brand });
  y -= 18;
  page.drawText("Electronic signature certificate", { x: L, y, size: 10, font, color: gray });
  y -= 26;

  const row = (label: string, value?: string) => {
    if (!value) return;
    const lines = wrap(clean(value), font, 10.5, CW - 130);
    ensure(14 * lines.length + 6);
    page.drawText(label, { x: L, y, size: 9.5, font: bold, color: gray });
    lines.forEach((ln, i) => page.drawText(ln, { x: L + 130, y: y - i * 14, size: 10.5, font, color: ink }));
    y -= 14 * Math.max(1, lines.length) + 6;
  };
  row("Driver", input.driverName);
  row("Document", input.title);
  row("Category", input.category);
  row("Date of event", input.eventDate);
  row("Notes", input.notes);
  row("Sent by", input.sentBy);
  row("Attached file", originalPages ? `${originalPages} page(s), included before this certificate` : "None");
  y -= 8;

  if (input.statement !== undefined) {
    ensure(40);
    page.drawRectangle({ x: L, y: y + 4, width: CW, height: 0.75, color: line });
    y -= 14;
    text("DRIVER STATEMENT", 9.5, bold, gray, 6);
    if (input.statementPrompt) text(input.statementPrompt, 9, font, gray, 4);
    y -= 4;
    text(input.statement || "(blank)", 11, font, ink, 5);
    y -= 8;
  }

  ensure(40);
  page.drawRectangle({ x: L, y: y + 4, width: CW, height: 0.75, color: line });
  y -= 14;
  text("ACKNOWLEDGMENT", 9.5, bold, gray, 6);
  text(input.ack, 11, font, ink, 5);
  text("I agree that my electronic signature below is the legal equivalent of my handwritten signature.", 9, font, gray, 4);
  y -= 14;

  // Signature box
  const boxH = 110;
  ensure(boxH + 70);
  page.drawRectangle({ x: L, y: y - boxH, width: CW, height: boxH, borderColor: line, borderWidth: 1, color: rgb(0.985, 0.988, 0.995) });
  const s = Math.min((CW - 40) / sig.width, (boxH - 28) / sig.height);
  page.drawImage(sig, { x: L + 20, y: y - boxH + 20, width: sig.width * s, height: sig.height * s });
  page.drawLine({ start: { x: L + 20, y: y - boxH + 16 }, end: { x: R - 20, y: y - boxH + 16 }, thickness: 0.75, color: gray });
  y -= boxH + 18;
  page.drawText(`Signed by: ${signer}`, { x: L, y, size: 11, font: bold, color: ink });
  page.drawText(when, { x: R - font.widthOfTextAtSize(when, 10), y, size: 10, font, color: gray });
  y -= 30;

  text("AUDIT TRAIL", 9, bold, gray, 5);
  const audit = [
    `Signed at: ${when} (${input.signedAt.toISOString()})`,
    `IP address: ${clean(input.ip) || "unknown"}`,
    `Device: ${clean(input.userAgent).slice(0, 140) || "unknown"}`,
    input.originalSha256 ? `Original file SHA-256: ${input.originalSha256}` : "",
    `Reference: ${input.docId}`,
  ].filter(Boolean);
  for (const a of audit) text(a, 8, font, gray, 3.5);
  footer(page);

  pdf.setTitle(`${clean(input.title)} - ${clean(input.driverName)} (signed)`);
  pdf.setProducer("Signudoc");
  pdf.setCreator(company);
  return pdf.save();
}
