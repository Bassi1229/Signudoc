// Local check of the signing logic: npm run test:sign  -> writes scripts/out/*.pdf
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { PDFDocument, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { signDocument, type SignInput } from "../lib/sign";
import { DEFAULT_DOC_TYPES, fillAck } from "../lib/defaults";

async function main() {
  mkdirSync("scripts/out", { recursive: true });

  const src = await PDFDocument.create();
  const f = await src.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 2; i++) {
    const p = src.addPage([612, 792]);
    p.drawText(`MOTOR VEHICLE RECORD - page ${i}`, { x: 50, y: 740, size: 16, font: f });
  }
  const pdfBytes = await src.save();

  const sig = new Uint8Array(await sharp(Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="190"><path d="M20 140 C 80 20, 120 180, 180 90 S 260 40, 300 130 S 420 60, 470 110 L 560 80" stroke="#0b1a3a" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`,
  )).png().toBuffer());
  const logo = new Uint8Array(await sharp(Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="120"><rect x="0" y="10" width="100" height="100" rx="14" fill="#c8102e"/><text x="18" y="82" font-size="56" font-family="Arial" font-weight="bold" fill="#fff">JS</text><text x="115" y="75" font-size="40" font-family="Arial" font-weight="bold" fill="#1a1a1a">TRANSPORT</text></svg>`,
  )).png().toBuffer());

  const brand = { companyName: "JS Transportation", address: "Kansas City, KS", phone: "(913) 555-0100", color: "#c8102e", logo: { bytes: logo, mime: "image/png" } };
  const base = {
    signaturePng: sig, signerName: "José “Joe” Martínez", docId: "AbCdEfGhIjKlMnOpQrStUvWxYz012345",
    driverName: "Jose Martinez", brand, signedAt: new Date(), ip: "203.0.113.7",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
  };
  const t = (id: string) => DEFAULT_DOC_TYPES.find((x) => x.id === id)!;

  const cases: [string, SignInput][] = [
    ["mvr", { ...base, original: pdfBytes, mime: "application/pdf", originalSha256: createHash("sha256").update(pdfBytes).digest("hex"),
      title: t("annual-mvr").name, category: "Compliance", sentBy: "Taap Bassi, Safety", ack: fillAck(t("annual-mvr").ack, brand.companyName) }],
    ["violations-cert", { ...base, title: t("annual-violations").name, category: "Compliance",
      ack: fillAck(t("annual-violations").ack, brand.companyName), statementPrompt: t("annual-violations").statementPrompt,
      statement: "03/14/2026 - Joplin, MO - Speeding 9 over - CMV\n08/02/2026 - Salina, KS - Failure to signal - CMV" }],
    ["accident-long", { ...base, title: t("accident-report").name, category: "Safety", eventDate: "2026-12-01",
      ack: fillAck(t("accident-report").ack, brand.companyName), statementPrompt: t("accident-report").statementPrompt,
      statement: Array(40).fill("I was backing into door 14 at the receiver when the trailer contacted the bollard on the driver side.").join(" ") }],
    ["no-logo", { ...base, brand: { ...brand, logo: undefined, color: "#0f2140" }, title: "HOS Violation", notes: "11-hour limit exceeded by 25 min.",
      ack: fillAck(t("hos-violation").ack, brand.companyName) }],
  ];
  for (const [name, input] of cases) {
    const out = await signDocument(input);
    writeFileSync(`scripts/out/${name}.pdf`, out);
    console.log(`${name}: ${(await PDFDocument.load(out)).getPageCount()} pages`);
  }
}
main();
