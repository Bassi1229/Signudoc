import { getDoc, getSettings } from "@/lib/store";
import { fillAck } from "@/lib/defaults";
import SignForm from "./SignForm";

export const dynamic = "force-dynamic";

export default async function SignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [doc, s] = await Promise.all([getDoc(id), getSettings()]);

  return (
    <div style={{ ["--brand" as any]: s.brandColor }}>
      <div className="driver-head">
        {s.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.logoUrl} alt={s.companyName} className="driver-logo" />
        ) : (
          <div className="driver-company">{s.companyName}</div>
        )}
      </div>
      <div className="wrap narrow">
        {!doc ? (
          <div className="card done">
            <div className="big">⚠️</div>
            <h1>Link not found</h1>
            <p className="muted">This link is invalid or the document was removed. Call the office{s.phone ? ` at ${s.phone}` : ""}.</p>
          </div>
        ) : (
          <SignForm
            id={doc.id}
            company={s.companyName}
            officePhone={s.phone}
            driverName={doc.driverName}
            title={doc.title}
            eventDate={doc.eventDate}
            notes={doc.notes}
            hasFile={!!doc.urls.original}
            mime={doc.mime}
            ack={doc.ack || fillAck("I have received and reviewed this document from {company}.", s.companyName)}
            askStatement={!!doc.askStatement}
            statementPrompt={doc.statementPrompt}
            alreadySigned={doc.status === "signed"}
          />
        )}
      </div>
    </div>
  );
}
