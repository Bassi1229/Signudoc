// Local check of the signing logic: npm run test:sign  -> writes scripts/out/*.pdf
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { signDocument } from "../lib/sign";

async function main() {
  mkdirSync("scripts/out", { recursive: true });

  // Sample 2-page "violation" PDF
  const src = await PDFDocument.create();
  const f = await src.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 2; i++) {
    const p = src.addPage([612, 792]);
    p.drawText(`DRIVER VIOLATION NOTICE - page ${i}`, { x: 50, y: 740, size: 16, font: f });
    p.drawText("HOS: 11-hour driving limit exceeded by 25 minutes on 12/02/2026.", { x: 50, y: 700, size: 11, font: f });
  }
  const pdfBytes = await src.save();

  const sigSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="190"><path d="M20 140 C 80 20, 120 180, 180 90 S 260 40, 300 130 S 420 60, 470 110 L 560 80" stroke="#0b1a3a" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`;
  const signaturePng = new Uint8Array(await sharp(Buffer.from(sigSvg)).png().toBuffer());

  const photo = new Uint8Array(
    await sharp({ create: { width: 1200, height: 1600, channels: 3, background: "#e9e4d8" } })
      .composite([{ input: Buffer.from(`<svg width="1200" height="1600"><text x="80" y="200" font-size="70" font-family="Arial">ROADSIDE INSPECTION REPORT</text></svg>`) }])
      .jpeg().toBuffer(),
  );

  const base = {
    signaturePng,
    signerName: "José “Joe” Martínez",
    docId: "AbCdEfGhIjKlMnOpQrStUvWxYz012345",
    driverName: "Jose Martinez",
    violationType: "Hours of Service (HOS)",
    violationDate: "2026-12-02",
    notes: "11-hour driving limit exceeded by 25 min. Please review with dispatch before your next load.",
    companyName: "JS Transportation",
    signedAt: new Date(),
    ip: "203.0.113.7",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
  };

  const a = await signDocument({ ...base, original: pdfBytes, mime: "application/pdf", originalSha256: createHash("sha256").update(pdfBytes).digest("hex") });
  writeFileSync("scripts/out/signed-from-pdf.pdf", a);
  const b = await signDocument({ ...base, original: photo, mime: "image/jpeg", originalSha256: createHash("sha256").update(photo).digest("hex") });
  writeFileSync("scripts/out/signed-from-photo.pdf", b);

  for (const [n, bytes] of [["pdf", a], ["photo", b]] as const) {
    const d = await PDFDocument.load(bytes);
    console.log(`${n}: ${d.getPageCount()} pages, ${bytes.length} bytes`);
  }
}
main();
