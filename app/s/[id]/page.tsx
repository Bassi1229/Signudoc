import { getDoc } from "@/lib/store";
import { companyName } from "@/lib/auth";
import SignForm from "./SignForm";

export const dynamic = "force-dynamic";

export default async function SignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getDoc(id);
  const company = companyName();

  return (
    <>
      <div className="topbar">
        <div className="brand">{company.toUpperCase()}</div>
      </div>
      <div className="wrap narrow">
        {!doc ? (
          <div className="card done">
            <div className="big">⚠️</div>
            <h1>Link not found</h1>
            <p className="muted">This link is invalid or the document was removed. Call the office.</p>
          </div>
        ) : (
          <SignForm
            id={doc.id}
            company={company}
            driverName={doc.driverName}
            violationType={doc.violationType}
            violationDate={doc.violationDate}
            notes={doc.notes}
            mime={doc.mime}
            alreadySigned={doc.status === "signed"}
          />
        )}
      </div>
    </>
  );
}
