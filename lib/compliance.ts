import type { DocType } from "./defaults";
import type { DocRecord, Driver } from "./store";

export type DueStatus = "ok" | "due-soon" | "overdue" | "missing";

export type DueItem = {
  driverId: string;
  driverName: string;
  typeId: string;
  typeName: string;
  status: DueStatus;
  lastSigned?: string;
  dueDate?: string;
  pendingDocId?: string; // sent but not signed yet
};

const DAY = 86_400_000;
export const DUE_SOON_DAYS = 30;

function matchesType(d: DocRecord, t: DocType) {
  return d.docTypeId ? d.docTypeId === t.id : d.title === t.name;
}

/** Yearly-document status for every active driver × every yearly document type. */
export function computeDue(drivers: Driver[], docs: DocRecord[], types: DocType[], now = new Date()): DueItem[] {
  const yearly = types.filter((t) => t.yearly);
  const items: DueItem[] = [];
  for (const drv of drivers.filter((d) => d.active)) {
    const mine = docs.filter((d) => d.driverId === drv.id);
    for (const t of yearly) {
      const ofType = mine.filter((d) => matchesType(d, t));
      const signed = ofType
        .filter((d) => d.status === "signed" && d.signed)
        .sort((a, b) => b.signed!.signedAt.localeCompare(a.signed!.signedAt))[0];
      const pending = ofType.find((d) => d.status !== "signed");
      let status: DueStatus = "missing";
      let dueDate: string | undefined;
      if (signed) {
        const due = new Date(new Date(signed.signed!.signedAt).getTime() + 365 * DAY);
        dueDate = due.toISOString();
        const left = (due.getTime() - now.getTime()) / DAY;
        status = left < 0 ? "overdue" : left <= DUE_SOON_DAYS ? "due-soon" : "ok";
      }
      items.push({
        driverId: drv.id,
        driverName: drv.name,
        typeId: t.id,
        typeName: t.name,
        status,
        lastSigned: signed?.signed?.signedAt,
        dueDate,
        pendingDocId: pending?.id,
      });
    }
  }
  const rank: Record<DueStatus, number> = { overdue: 0, "due-soon": 1, missing: 2, ok: 3 };
  return items.sort((a, b) => rank[a.status] - rank[b.status] || (a.dueDate || "").localeCompare(b.dueDate || ""));
}
