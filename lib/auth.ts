// Shared by middleware (edge) and route handlers (node). Web Crypto only.
export const ADMIN_COOKIE = "sd_admin";

export async function adminToken(): Promise<string> {
  const pw = process.env.ADMIN_PASSWORD || "";
  if (!pw) return "";
  const data = new TextEncoder().encode(`signudoc:${pw}`);
  const h = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function companyName(): string {
  return process.env.COMPANY_NAME || "JS Transportation";
}
