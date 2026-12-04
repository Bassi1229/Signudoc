# Signudoc — Driver Document Signing

JS Transportation's tool for getting drivers to sign documents from their phone: violations and write-ups,
annual MVR reviews, annual certificates of violations, Clearinghouse consent, accident statements, policy
acknowledgments, equipment receipts, pay deductions, and any custom document type you add.

**Office features**
- **Settings:** upload your logo, set brand color, company name, address and phone (used on the driver page and signed PDFs).
- **Document types:** built-in trucking types, fully editable. Each has the wording the driver agrees to, an optional
  "driver writes a statement" box, and an optional **yearly** flag.
- **Drivers:** saved list (name, phone, truck #, hire date, active). Each driver has a file page with their full
  signing history and yearly-document status.
- **Yearly tracking:** for every active driver and every yearly type: *On file / Due soon (30 days) / Overdue / Not on file*,
  with a one-tap **Send** button.

**How it works**

1. Office logs in at `/admin`, picks a driver and a document type, and optionally attaches a PDF or photo.
2. Tap **Text driver** — your phone's Messages app opens with the driver's number and a private signing link already filled in. (Or **Copy link** and send it any way you like.)
3. The driver opens the link, reviews the document, writes a statement if the type asks for one, signs with their finger, and taps **Sign & send to office**.
4. The office list updates: *Not opened → Viewed → Signed*. Download the signed PDF.

The signed PDF contains the original pages (each stamped in the footer with who signed and when) plus a **signature certificate page** with the signature, the driver's acknowledgment, and an audit trail: time (Central), IP address, device, and a SHA-256 fingerprint of the original document.

## Deploy on Vercel

1. Push this repo to GitHub (`Bassi1229/Signudoc`).
2. In Vercel (team **js-transportation-app**) → **Add New → Project** → import `Signudoc`. Framework: Next.js (auto-detected).
3. In the project → **Storage → Create → Blob** → connect it to the project. This adds `BLOB_READ_WRITE_TOKEN` automatically.
4. **Settings → Environment Variables**:
   - `ADMIN_PASSWORD` — the office login password
   - `COMPANY_NAME` — `JS Transportation` (optional; that's the default)
5. Redeploy. Optional: add a domain like `sign.ctldispatch.com` under **Settings → Domains**.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in ADMIN_PASSWORD and BLOB_READ_WRITE_TOKEN
npm run dev                  # http://localhost:3000
npm run test:sign            # renders sample signed PDFs to scripts/out/
```

## Notes

- **No database.** Everything lives in Vercel Blob (`settings/`, `brand/`, `drivers/`, `docs/<id>/`). The `<id>` is a 32-character random token that doubles as the driver's private link — only someone with the link can open it.
- **Upload limit ~4 MB** (Vercel's request limit). Phone photos are automatically straightened and shrunk before upload.
- **iPhone HEIC photos** are converted by the browser; if one fails, set *Settings → Camera → Formats → Most Compatible*.
- A document can only be signed once. Delete and re-upload to resend.
- Drivers don't need an account or app — any phone browser works.

## Project layout

```
app/admin/            office dashboard (password protected by middleware.ts)
app/s/[id]/           driver signing page
app/api/admin/docs    upload + list + delete
app/api/sign/[id]     submit signature (POST), mark viewed (PUT)
app/api/file/[id]     serve original or signed PDF
lib/sign.ts           builds the signed PDF (pdf-lib)
lib/store.ts          Vercel Blob storage
```
