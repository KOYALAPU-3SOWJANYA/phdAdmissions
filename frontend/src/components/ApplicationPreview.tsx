import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InfoRow, StatusBadge } from "@/components/common";
import { ACADEMIC_LEVELS, DOCUMENT_TYPES } from "@/lib/constants";
import type { ApplicationDetail } from "@/lib/types";
import { formatDate } from "@/lib/utils";

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

interface Props {
  detail: ApplicationDetail;
  name: string;
  email: string;
  mobile: string | null;
  onEdit?: (step: number) => void;
  documentActions?: (docId: string) => ReactNode;
}

export function ApplicationPreview({ detail, name, email, mobile, onEdit, documentActions }: Props) {
  const app = detail.application;
  const a = app.applicant;
  const edit = (step: number) =>
    onEdit ? (
      <button type="button" className="text-sm font-medium text-secondary hover:underline" onClick={() => onEdit(step)}>
        Edit
      </button>
    ) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Programme & personal information" action={edit(1)}>
        <dl className="divide-y">
          <InfoRow label="Programme" value={app.program?.name} />
          <InfoRow label="Full name" value={name} />
          <InfoRow label="Date of birth" value={formatDate(a.date_of_birth)} />
          <InfoRow label="Gender" value={a.gender} />
          <InfoRow label="Category" value={`${a.category ?? "-"}${a.is_pwd ? " (PwD)" : ""}`} />
          <InfoRow label="Nationality" value={a.nationality} />
          <InfoRow label="Father's name" value={a.father_name} />
          <InfoRow label="Mother's name" value={a.mother_name} />
          <InfoRow label="ID proof" value={a.id_proof_type ? `${a.id_proof_type} ending ${a.id_proof_last4}` : null} />
        </dl>
      </Section>
      <Section title="Contact information" action={edit(2)}>
        <dl className="divide-y">
          <InfoRow label="Email" value={email} />
          <InfoRow label="Mobile" value={mobile} />
          <InfoRow label="Alternate mobile" value={a.alternate_mobile} />
          <InfoRow label="Address" value={a.address_line} />
          <InfoRow label="City / State" value={a.city ? `${a.city}, ${a.state}` : null} />
          <InfoRow label="PIN code / Country" value={a.pincode ? `${a.pincode}, ${a.country}` : null} />
        </dl>
      </Section>
      <div className="lg:col-span-2">
        <Section title="Educational qualifications" action={edit(3)}>
          {app.academic_records.length === 0 ? (
            <p className="text-sm text-muted-foreground">Not added yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Level</TableHead>
                  <TableHead>Degree</TableHead>
                  <TableHead>Institution</TableHead>
                  <TableHead>Year</TableHead>
                  <TableHead>Score</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {app.academic_records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{ACADEMIC_LEVELS[r.level] ?? r.level}</TableCell>
                    <TableCell>{r.degree}{r.specialization ? ` (${r.specialization})` : ""}</TableCell>
                    <TableCell>{r.institution}</TableCell>
                    <TableCell>{r.year_of_passing}</TableCell>
                    <TableCell>{r.score}{r.score_type === "percentage" ? "%" : " CGPA"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Section>
      </div>
      <Section title="Research details" action={edit(4)}>
        <dl className="divide-y">
          <InfoRow label="Research area" value={app.research?.research_area} />
          <InfoRow label="Interests" value={app.research?.research_interests} />
          <InfoRow label="Proposal title" value={app.research?.proposal_title} />
          <InfoRow label="Abstract" value={app.research?.proposal_abstract} />
          <InfoRow label="Publications" value={app.research?.publications} />
          <InfoRow
            label="Preferred supervisors"
            value={detail.preferences.length ? detail.preferences.map((p) => `${p.rank}. ${p.supervisor_name}`).join(", ") : null}
          />
        </dl>
      </Section>
      <div className="space-y-4">
        <Section title="Entrance examinations" action={edit(5)}>
          {app.entrance_exams.length === 0 ? (
            <p className="text-sm text-muted-foreground">Not added yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {app.entrance_exams.map((e) => (
                <li key={e.id} className="rounded-md border p-3">
                  <p className="font-medium">{e.exam_name} {e.exam_year}</p>
                  <p className="text-muted-foreground">
                    {e.exemption_claimed
                      ? `Exemption claimed: ${e.exemption_reason}`
                      : `Score ${e.score ?? "-"}${e.max_score ? ` / ${e.max_score}` : ""}${e.rank ? ` · Rank ${e.rank}` : ""}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Employment / experience" action={edit(6)}>
          {app.employments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No employment added.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {app.employments.map((e) => (
                <li key={e.id} className="rounded-md border p-3">
                  <p className="font-medium">{e.designation}, {e.organization}</p>
                  <p className="text-muted-foreground">{formatDate(e.from_date)} to {e.is_current ? "present" : formatDate(e.to_date)}</p>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <div className="lg:col-span-2">
        <Section title="Uploaded documents" action={edit(7)}>
          {app.documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents uploaded.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Document</TableHead>
                  <TableHead>File</TableHead>
                  <TableHead>Status</TableHead>
                  {documentActions && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {app.documents.map((d) => (
                  <TableRow key={d.id} className={d.is_current ? "" : "opacity-50"}>
                    <TableCell>
                      {DOCUMENT_TYPES[d.doc_type] ?? d.doc_type}
                      {!d.is_current && <span className="ml-1 text-xs">(replaced, v{d.version})</span>}
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate text-muted-foreground">{d.original_filename}</TableCell>
                    <TableCell>
                      <StatusBadge status={d.status} />
                      {d.rejection_reason && <p className="mt-1 text-xs text-amber-700">{d.rejection_reason}</p>}
                    </TableCell>
                    {documentActions && <TableCell className="text-right">{documentActions(d.id)}</TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Section>
      </div>
    </div>
  );
}
