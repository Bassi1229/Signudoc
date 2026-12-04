// Browser-only helpers shared by admin pages.

export function signLink(id: string) {
  return `${window.location.origin}/s/${id}`;
}

export function smsHref(phone: string, driverName: string, title: string, id: string, company: string) {
  const first = driverName.split(" ")[0];
  const msg = `Hi ${first}, ${company} needs you to review and sign: ${title}. Open this link on your phone to sign: ${signLink(id)}`;
  // "?&body=" works on both iPhone and Android
  return `sms:${phone}?&body=${encodeURIComponent(msg)}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    prompt("Copy this:", text);
    return false;
  }
}

/** Re-encode an image in the browser: applies EXIF rotation, shrinks, and outputs JPEG or PNG. */
export async function normalizeImage(file: File, max = 2200, type: "image/jpeg" | "image/png" = "image/jpeg"): Promise<File> {
  try {
    let source: CanvasImageSource & { width: number; height: number };
    if (file.type === "image/svg+xml") {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await img.decode();
      source = img;
    } else {
      source = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    }
    const s = Math.min(1, max / Math.max(source.width, source.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(source.width * s));
    c.height = Math.max(1, Math.round(source.height * s));
    const ctx = c.getContext("2d")!;
    if (type === "image/jpeg") {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(source, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((res) => c.toBlob(res, type, 0.86));
    if (!blob) return file;
    const ext = type === "image/png" ? "png" : "jpg";
    return new File([blob], file.name.replace(/\.\w+$/, "") + "." + ext, { type });
  } catch {
    return file;
  }
}

export function fmt(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function fmtDay(iso?: string) {
  if (!iso) return "";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? (() => { const [y, m, dd] = iso.split("-").map(Number); return new Date(y, m - 1, dd); })()
    : new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export const DUE_LABEL: Record<string, string> = {
  overdue: "Overdue",
  "due-soon": "Due soon",
  missing: "Not on file",
  ok: "On file",
};
