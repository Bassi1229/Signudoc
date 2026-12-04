import { PDFDocument, PDFPage, StandardFonts, rgb } from "pdf-lib";

export type SignInput = {
  original: Uint8Array;
  mime: string; // application/pdf, image/jpeg, image/png
  signaturePng: Uint8Array;
  signerName: string;
  docId: string;
  driverName: string;
  violationType: string;
  violationDate?: string;
  notes?: string;
  companyName: string;
  signedAt: Date;
  ip?: string;
  userAgent?: string;
  originalSha256: string;
};

const LETTER: [number, number] = [612, 792];

// Standard PDF fonts only support WinAnsi characters.
export function clean(s: string | undefined | null): string {
  return (s ?? "")
    .normalize("NFKD")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7E\n]/g, "")
    .trim();
}

export function formatCentral(d: Date): string {
  return (
    d.toLocaleString("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    }) + " CT"
  );
}

async function loadOriginal(input: SignInput): Promise<PDFDocument> {
  if (input.mime === "application/pdf") {
    return PDFDocument.load(input.original, { ignoreEncryption: true });
  }
  const pdf = await PDFDocument.create();
  const img =
    input.mime === "image/png"
      ? await pdf.embedPng(input.original)
      : await pdf.embedJpg(input.original);
  const page = pdf.addPage(LETTER);
  const margin = 36;
  const maxW = LETTER[0] - margin * 2;
  const maxH = LETTER[1] - margin * 2 - 20;
  const scale = Math.min(maxW / img.width, maxH / img.height, 1);
  const w = img.width * scale;
  const h = img.height * scale;
  page.drawImage(img, { x: (LETTER[0] - w) / 2, y: LETTER[1] - margin - h, width: w, height: h });
  return pdf;
}

function wrap(text: string, font: any, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) > maxWidth && line) {
        out.push(line);
        line = word;
      } else line = test;
    }
    out.push(line);
  }
  return out;
}

/** Returns the signed PDF: original pages stamped in the footer + a signature certificate page. */
export async function signDocument(input: SignInput): Promise<Uint8Array> {
  const pdf = await loadOriginal(input);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const sig = await pdf.embedPng(input.signaturePng);

  const signer = clean(input.signerName);
  const when = formatCentral(input.signedAt);
  const shortId = input.docId.slice(0, 10);

  // Footer stamp on every original page
  const pages = pdf.getPages();
  pages.forEach((p: PDFPage, i: number) => {
    const { width } = p.getSize();
    const text = `Signed electronically by ${signer} on ${when}  |  Signudoc ${shortId}  |  Page ${i + 1} of ${pages.length}`;
    const size = 7;
    const tw = font.widthOfTextAtSize(text, size);
    p.drawRectangle({ x: 0, y: 0, width, height: 14, color: rgb(1, 1, 1), opacity: 0.85 });
    p.drawText(text, { x: Math.max(8, (width - tw) / 2), y: 4, size, font, color: rgb(0.25, 0.25, 0.3) });
  });

  // Certificate page
  const page = pdf.addPage(LETTER);
  const [W, H] = LETTER;
  const L = 54;
  const navy = rgb(0.06, 0.13, 0.25);
  const gray = rgb(0.35, 0.37, 0.42);
  let y = H - 60;

  page.drawRectangle({ x: 0, y: H - 90, width: W, height: 90, color: navy });
  page.drawText(clean(input.companyName).toUpperCase(), { x: L, y: H - 45, size: 18, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Driver Violation Acknowledgment - Signature Certificate", {
    x: L, y: H - 68, size: 11, font, color: rgb(0.8, 0.85, 0.95),
  });
  y = H - 130;

  const row = (label: string, value: string) => {
    page.drawText(label, { x: L, y, size: 10, font: bold, color: gray });
    const lines = wrap(clean(value) || "-", font, 11, W - L - 190);
    lines.forEach((ln, i) => page.drawText(ln, { x: L + 150, y: y - i * 14, size: 11, font, color: navy }));
    y -= 14 * Math.max(1, lines.length) + 8;
  };

  row("Driver", input.driverName);
  row("Violation type", input.violationType);
  if (input.violationDate) row("Violation date", input.violationDate);
  if (input.notes) row("Notes", input.notes);
  row("Document ID", input.docId);

  y -= 10;
  const statement =
    `I, ${signer}, acknowledge that I have received and reviewed the attached violation document ` +
    `from ${clean(input.companyName)}. My signature confirms receipt and review; it does not by itself ` +
    `admit fault unless stated in the document.`;
  for (const ln of wrap(statement, font, 11, W - L * 2)) {
    page.drawText(ln, { x: L, y, size: 11, font, color: navy });
    y -= 16;
  }

  // Signature box
  y -= 20;
  const boxH = 120;
  page.drawRectangle({
    x: L, y: y - boxH, width: W - L * 2, height: boxH,
    borderColor: rgb(0.75, 0.78, 0.84), borderWidth: 1, color: rgb(0.98, 0.98, 1),
  });
  const maxW = W - L * 2 - 40;
  const maxH = boxH - 30;
  const s = Math.min(maxW / sig.width, maxH / sig.height);
  page.drawImage(sig, { x: L + 20, y: y - boxH + 22, width: sig.width * s, height: sig.height * s });
  page.drawLine({ start: { x: L + 20, y: y - boxH + 18 }, end: { x: W - L - 20, y: y - boxH + 18 }, thickness: 0.75, color: gray });
  y -= boxH + 18;
  page.drawText(`Signed by: ${signer}`, { x: L, y, size: 11, font: bold, color: navy });
  y -= 30;

  page.drawText("Audit trail", { x: L, y, size: 10, font: bold, color: gray });
  y -= 16;
  const audit = [
    `Signed at: ${when} (${input.signedAt.toISOString()})`,
    `IP address: ${clean(input.ip) || "unknown"}`,
    `Device: ${clean(input.userAgent).slice(0, 110) || "unknown"}`,
    `Original document SHA-256: ${input.originalSha256}`,
  ];
  for (const a of audit) {
    for (const ln of wrap(a, font, 8.5, W - L * 2)) {
      page.drawText(ln, { x: L, y, size: 8.5, font, color: gray });
      y -= 12;
    }
  }

  pdf.setTitle(`Signed violation - ${clean(input.driverName)} - ${clean(input.violationType)}`);
  pdf.setProducer("Signudoc");
  pdf.setCreator(clean(input.companyName));
  return pdf.save();
}
