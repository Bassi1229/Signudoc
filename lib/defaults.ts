export type DocType = {
  id: string;
  name: string;
  category: "Compliance" | "Safety" | "Discipline" | "Onboarding" | "Equipment" | "Pay" | "Other";
  /** Acknowledgment the driver agrees to, printed on the signed PDF. {company} is replaced. */
  ack: string;
  /** Must be renewed every 12 months (tracked per driver). */
  yearly: boolean;
  /** Driver types a written answer/statement before signing. */
  askStatement: boolean;
  statementPrompt?: string;
};

export type Settings = {
  companyName: string;
  address?: string;
  phone?: string;
  brandColor: string;
  logoUrl?: string;
  logoMime?: string;
  docTypes: DocType[];
  updatedAt?: string;
};

export const CATEGORIES: DocType["category"][] = [
  "Compliance", "Safety", "Discipline", "Onboarding", "Equipment", "Pay", "Other",
];

const ACK = "I have received and reviewed this document from {company}.";

export const DEFAULT_DOC_TYPES: DocType[] = [
  {
    id: "annual-mvr",
    name: "Annual MVR Review",
    category: "Compliance",
    yearly: true,
    askStatement: false,
    ack:
      "I have received and reviewed a copy of my motor vehicle record (MVR) obtained by {company} as part of the annual review of my driving record (49 CFR 391.25).",
  },
  {
    id: "annual-violations",
    name: "Annual Certificate of Violations",
    category: "Compliance",
    yearly: true,
    askStatement: true,
    statementPrompt:
      "List every traffic violation (other than parking) you were convicted of or forfeited bond for in the past 12 months: date, location, offense and vehicle type. If none, write NONE.",
    ack:
      "I certify that the list above is a true and complete list of traffic violations (other than parking) for which I have been convicted or forfeited bond or collateral during the past 12 months (49 CFR 391.27).",
  },
  {
    id: "clearinghouse-consent",
    name: "Clearinghouse Limited Query Consent",
    category: "Compliance",
    yearly: true,
    askStatement: false,
    ack:
      "I consent to {company} conducting limited queries of the FMCSA Drug and Alcohol Clearinghouse to determine whether drug or alcohol violation information about me exists, for the duration of my employment and at least once per year.",
  },
  {
    id: "drug-alcohol-policy",
    name: "Drug & Alcohol Policy Acknowledgment",
    category: "Compliance",
    yearly: false,
    askStatement: false,
    ack: "I have received and read the {company} drug and alcohol testing policy and understand it is a condition of my employment.",
  },
  {
    id: "violation",
    name: "Violation / Write-up",
    category: "Discipline",
    yearly: false,
    askStatement: false,
    ack: `${ACK} My signature confirms receipt and review; it does not by itself admit fault unless stated in the document.`,
  },
  {
    id: "hos-violation",
    name: "Hours of Service (HOS) Violation",
    category: "Discipline",
    yearly: false,
    askStatement: false,
    ack: `${ACK} My signature confirms receipt and review; it does not by itself admit fault unless stated in the document.`,
  },
  {
    id: "roadside-inspection",
    name: "Roadside Inspection / DOT Report",
    category: "Safety",
    yearly: false,
    askStatement: false,
    ack: ACK,
  },
  {
    id: "accident-report",
    name: "Accident / Incident Report",
    category: "Safety",
    yearly: false,
    askStatement: true,
    statementPrompt: "Describe what happened in your own words: date, time, location, what you saw, and anyone involved.",
    ack: "I certify that my statement above is true and complete to the best of my knowledge.",
  },
  {
    id: "safety-meeting",
    name: "Safety Meeting / Training Sign-off",
    category: "Safety",
    yearly: false,
    askStatement: false,
    ack: "I attended or reviewed this safety training from {company} and understand the material.",
  },
  {
    id: "handbook",
    name: "Driver Handbook / Policy Acknowledgment",
    category: "Onboarding",
    yearly: false,
    askStatement: false,
    ack: "I have received and read this policy from {company} and agree to follow it.",
  },
  {
    id: "equipment-receipt",
    name: "Equipment Receipt (truck, keys, fuel card, ELD)",
    category: "Equipment",
    yearly: false,
    askStatement: false,
    ack: "I have received the equipment listed and agree to return it in the same condition, normal wear excepted.",
  },
  {
    id: "deduction-authorization",
    name: "Pay Deduction / Advance Authorization",
    category: "Pay",
    yearly: false,
    askStatement: false,
    ack: "I authorize {company} to make the deduction(s) described in this document from my pay.",
  },
  {
    id: "other",
    name: "Other Document",
    category: "Other",
    yearly: false,
    askStatement: false,
    ack: ACK,
  },
];

export const DEFAULT_SETTINGS: Settings = {
  companyName: process.env.COMPANY_NAME || "JS Transportation",
  brandColor: "#0f2140",
  docTypes: DEFAULT_DOC_TYPES,
};

export function fillAck(ack: string, company: string) {
  return ack.replaceAll("{company}", company);
}
