import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Check, Download, Eye, RotateCcw, Trash2, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ApplicationPreview } from "@/components/ApplicationPreview";
import { ErrorState, InfoRow, LoadingState, ProgressTracker, StatusBadge } from "@/components/common";
import { api, downloadProtectedFile, errorMessage, openProtectedFile } from "@/lib/api";
import { DECISIONS, DOCUMENT_TYPES } from "@/lib/constants";
import type { AdminApplication, Supervisor } from "@/lib/types";
import { formatDate, titleCase, toLocalInput } from "@/lib/utils";

type ReviewAction = "approved" | "rejected" | "reupload_requested";

export default function ApplicationDetailPage() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const key = ["admin-application", id];
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<AdminApplication>(`/admin/applications/${id}`)).data,
  });
  const { data: supervisors = [] } = useQuery({
    queryKey: ["admin-supervisors"],
    queryFn: async () => (await api.get<Supervisor[]>("/admin/supervisors")).data,
  });

  const [review, setReview] = useState<{ docId: string; action: ReviewAction } | null>(null);
  const [reason, setReason] = useState("");

  const act = useMutation({
    mutationFn: async ({ method = "post", url, body }: { method?: "post" | "put" | "delete"; url: string; body?: unknown }) =>
      (await api.request({ method, url, data: body })).data,
    onSuccess: async (res: { message?: string } | unknown) => {
      const msg = (res as { message?: string })?.message;
      toast.success(msg ?? "Saved");
      await qc.invalidateQueries({ queryKey: key });
      await qc.invalidateQueries({ queryKey: ["admin-applications"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;

  const { detail, scores } = data;
  const app = detail.application;
  const deptSupervisors = supervisors.filter((s) => s.department_id === app.program?.department_id && s.is_active);
  const locked = app.status === "enrolled";

  const submitReview = () => {
    if (!review) return;
    act.mutate(
      { url: `/admin/documents/${review.docId}/review`, body: { action: review.action, reason: reason || null } },
      { onSuccess: () => { setReview(null); setReason(""); } },
    );
  };

  const docActions = (docId: string) => {
    const doc = app.documents.find((d) => d.id === docId);
    if (!doc) return null;
    const history = data.reviews[docId] ?? [];
    return (
      <div className="flex flex-wrap justify-end gap-1">
        <Button size="sm" variant="ghost" onClick={() => openProtectedFile(`/admin/documents/${docId}/file`).catch((e) => toast.error(errorMessage(e)))} title="Preview">
          <Eye />
        </Button>
        {doc.is_current && !locked && (
          <>
            <Button size="sm" variant="ghost" className="text-success" title="Approve" onClick={() => act.mutate({ url: `/admin/documents/${docId}/review`, body: { action: "approved" } })}>
              <Check />
            </Button>
            <Button size="sm" variant="ghost" className="text-warning" title="Request re-upload" onClick={() => setReview({ docId, action: "reupload_requested" })}>
              <RotateCcw />
            </Button>
            <Button size="sm" variant="ghost" className="text-destructive" title="Reject" onClick={() => setReview({ docId, action: "rejected" })}>
              <X />
            </Button>
          </>
        )}
        {history.length > 0 && <span className="self-center text-[11px] text-muted-foreground">{history.length} review{history.length > 1 ? "s" : ""}</span>}
      </div>
    );
  };

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <Link to="/admin/applications" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-navy"><ArrowLeft className="h-4 w-4" /> All applications</Link>
          <h1 className="page-title">{data.applicant_name}</h1>
          <p className="text-sm text-muted-foreground">
            {app.application_number} · {app.program?.name} · {data.applicant_email} · {data.applicant_mobile}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge status={app.status} />
            <StatusBadge status={app.payment_status} />
            <StatusBadge status={app.eligibility_status} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {app.status === "submitted" && (
            <Button onClick={() => act.mutate({ url: `/admin/applications/${id}/start-review` })} loading={act.isPending}>Start verification</Button>
          )}
          {app.payments.filter((p) => p.status === "paid").map((p) => (
            <Button key={p.id} variant="outline" size="sm" onClick={() => downloadProtectedFile(`/payments/${p.id}/receipt`, `receipt-${p.receipt_number}.pdf`)}>
              <Download /> {titleCase(p.purpose)} receipt
            </Button>
          ))}
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Application & documents</TabsTrigger>
          <TabsTrigger value="verification">Verification</TabsTrigger>
          <TabsTrigger value="exam">Entrance exam</TabsTrigger>
          <TabsTrigger value="evaluation">Proposal evaluation</TabsTrigger>
          <TabsTrigger value="interview">Interview</TabsTrigger>
          <TabsTrigger value="decision">Decision & enrollment</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <ApplicationPreview detail={detail} name={data.applicant_name} email={data.applicant_email} mobile={data.applicant_mobile} documentActions={docActions} />
        </TabsContent>

        <TabsContent value="verification">
          <VerificationTab id={id} data={data} act={act.mutate} pending={act.isPending} />
        </TabsContent>

        <TabsContent value="exam">
          <ExamTab id={id} data={data} act={act.mutate} pending={act.isPending} />
        </TabsContent>

        <TabsContent value="evaluation">
          <EvaluationTab id={id} data={data} supervisors={deptSupervisors} act={act.mutate} pending={act.isPending} />
        </TabsContent>

        <TabsContent value="interview">
          <InterviewTab id={id} data={data} act={act.mutate} pending={act.isPending} />
        </TabsContent>

        <TabsContent value="decision">
          <div className="grid gap-5 lg:grid-cols-3">
            <Card>
              <CardHeader><CardTitle>Score breakdown</CardTitle></CardHeader>
              <CardContent>
                <dl className="divide-y">
                  <InfoRow label={`Entrance exam (${app.cycle.exam_weight}%)`} value={scores.exam ?? "-"} />
                  <InfoRow label={`Proposal (${app.cycle.proposal_weight}%)`} value={scores.proposal ?? "-"} />
                  <InfoRow label={`Interview (${app.cycle.interview_weight}%)`} value={scores.interview ?? "-"} />
                  <InfoRow label="Weighted total" value={<span className="text-lg text-navy">{scores.total}</span>} />
                </dl>
              </CardContent>
            </Card>
            <DecisionCard id={id} data={data} supervisors={deptSupervisors} act={act.mutate} pending={act.isPending} />
            <Card>
              <CardHeader><CardTitle>Progress</CardTitle></CardHeader>
              <CardContent><ProgressTracker stages={detail.tracker} /></CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow><TableHead>When</TableHead><TableHead>Stage</TableHead><TableHead>Change</TableHead><TableHead>Note</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {data.history.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell className="whitespace-nowrap">{formatDate(h.created_at, true)}</TableCell>
                      <TableCell>{titleCase(h.stage)}</TableCell>
                      <TableCell>{h.from_value ? `${titleCase(h.from_value)} → ` : ""}{titleCase(h.to_value)}</TableCell>
                      <TableCell className="text-muted-foreground">{h.note ?? ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!review} onOpenChange={(o) => !o && setReview(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{review?.action === "rejected" ? "Reject document" : "Request re-upload"}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{review && DOCUMENT_TYPES[app.documents.find((d) => d.id === review.docId)?.doc_type ?? ""]}</p>
          <Field label="Reason (shown to the applicant)" required>
            <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The scan is blurred, upload a clear copy" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReview(null)}>Cancel</Button>
            <Button variant={review?.action === "rejected" ? "destructive" : "default"} onClick={submitReview} disabled={reason.trim().length < 3} loading={act.isPending}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

type Act = (v: { method?: "post" | "put" | "delete"; url: string; body?: unknown }) => void;
interface TabProps {
  id: string;
  data: AdminApplication;
  act: Act;
  pending: boolean;
}

function VerificationTab({ id, data, act, pending }: TabProps) {
  const app = data.detail.application;
  const [note, setNote] = useState("");
  const [correction, setCorrection] = useState("");
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Eligibility check</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <dl className="divide-y">
            <InfoRow label="Document verification" value={<StatusBadge status={app.doc_verification_status} />} />
            <InfoRow label="Payment" value={<StatusBadge status={app.payment_status} />} />
            <InfoRow label="Eligibility" value={<StatusBadge status={app.eligibility_status} />} />
          </dl>
          {app.doc_verification_status !== "approved" && <Alert variant="info">Approve all required documents (Application & documents tab) before marking the applicant eligible.</Alert>}
          <Field label="Note (optional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="flex gap-2">
            <Button variant="success" disabled={pending} onClick={() => act({ url: `/admin/applications/${id}/eligibility`, body: { status: "eligible", note: note || null } })}>Mark eligible</Button>
            <Button variant="destructive" disabled={pending} onClick={() => act({ url: `/admin/applications/${id}/eligibility`, body: { status: "not_eligible", note: note || null } })}>Not eligible</Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Request correction</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">Unlocks the application so the applicant can fix details and submit again. The application number is kept.</p>
          {app.correction_note && <Alert variant="warning" title="Current correction note">{app.correction_note}</Alert>}
          <Field label="What should the applicant correct?" required><Textarea rows={3} value={correction} onChange={(e) => setCorrection(e.target.value)} /></Field>
          <Button variant="outline" disabled={pending || correction.trim().length < 5} onClick={() => act({ url: `/admin/applications/${id}/request-correction`, body: { note: correction } })}>
            Unlock for correction
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function ExamTab({ id, data, act, pending }: TabProps) {
  const app = data.detail.application;
  const [status, setStatus] = useState(app.exam_status);
  const [score, setScore] = useState(app.exam_status === "pending" ? "" : String(data.scores.exam ?? ""));
  const [note, setNote] = useState("");
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Declared examinations</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {app.entrance_exams.map((e) => (
            <div key={e.id} className="rounded-md border p-3 text-sm">
              <p className="font-medium">{e.exam_name} {e.exam_year} {e.roll_number ? `· ${e.roll_number}` : ""}</p>
              <p className="text-muted-foreground">
                {e.exemption_claimed ? `Exemption claimed: ${e.exemption_reason}` : `Score ${e.score ?? "-"}${e.max_score ? ` / ${e.max_score}` : ""}${e.rank ? ` · Rank ${e.rank}` : ""}`}
                {e.valid_till ? ` · valid till ${formatDate(e.valid_till)}` : ""}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Record result</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Field label="Examination status" htmlFor="exam-status">
            <Select id="exam-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {["pending", "qualified", "exempted", "not_qualified"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
            </Select>
          </Field>
          <Field label="Normalised score (out of 100)" htmlFor="exam-score" hint="Used for the merit list. Required for qualified candidates.">
            <Input id="exam-score" type="number" step="0.01" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} />
          </Field>
          <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <Button disabled={pending} onClick={() => act({ url: `/admin/applications/${id}/exam`, body: { exam_status: status, exam_score: score === "" ? null : Number(score), note: note || null } })}>
            Save exam result
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function EvaluationTab({ id, data, supervisors, act, pending }: TabProps & { supervisors: Supervisor[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [type, setType] = useState<"proposal" | "interview">("proposal");
  const prefIds = new Set(data.detail.preferences.map((p) => p.supervisor_id));
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Assign faculty evaluators</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Field label="Evaluation type">
            <Select value={type} onChange={(e) => setType(e.target.value as "proposal" | "interview")}>
              <option value="proposal">Research proposal</option>
              <option value="interview">Interview panel</option>
            </Select>
          </Field>
          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {supervisors.map((s) => (
              <label key={s.id} className="flex items-center gap-3 rounded-md border p-2.5 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-navy" checked={selected.includes(s.id)} onChange={(e) => setSelected((cur) => (e.target.checked ? [...cur, s.id] : cur.filter((x) => x !== s.id)))} />
                <span className="flex-1">{s.name} <span className="text-muted-foreground">· {s.specialization}</span></span>
                {prefIds.has(s.id) && <span className="text-xs font-medium text-gold-700">Applicant's choice</span>}
                {!s.user_id && <span className="text-xs text-muted-foreground">no login</span>}
              </label>
            ))}
          </div>
          <Button disabled={pending || selected.length === 0} onClick={() => { act({ url: `/admin/applications/${id}/evaluators`, body: { supervisor_ids: selected, evaluation_type: type } }); setSelected([]); }}>
            Assign {selected.length || ""} evaluator{selected.length === 1 ? "" : "s"}
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Evaluations</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {data.evaluations.length === 0 && <p className="text-sm text-muted-foreground">No evaluators assigned yet.</p>}
          {data.evaluations.map((e) => (
            <div key={e.id} className="rounded-md border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{e.supervisor_name} <span className="font-normal text-muted-foreground">· {titleCase(e.evaluation_type)}</span></p>
                <div className="flex items-center gap-2">
                  <StatusBadge status={e.status === "submitted" ? "submitted_eval" : e.status} />
                  {e.status === "assigned" && (
                    <Button size="icon" variant="ghost" title="Remove" onClick={() => act({ method: "delete", url: `/admin/evaluations/${e.id}` })}><Trash2 className="text-destructive" /></Button>
                  )}
                </div>
              </div>
              {e.status === "submitted" && (
                <p className="mt-1 text-muted-foreground">Score <b className="text-foreground">{e.score}</b> · {titleCase(e.recommendation)} · {e.comments}</p>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function InterviewTab({ id, data, act, pending }: TabProps) {
  const app = data.detail.application;
  const tomorrow = new Date(Date.now() + 86_400_000);
  tomorrow.setHours(10, 0, 0, 0);
  const [form, setForm] = useState({ scheduled_at: toLocalInput(tomorrow), mode: "offline", venue_or_link: "", panel: "", instructions: "" });
  const [result, setResult] = useState<Record<string, { status: string; score: string; remarks: string }>>({});
  const canSchedule = app.eligibility_status === "eligible" && ["qualified", "exempted"].includes(app.exam_status);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Schedule interview</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {!canSchedule && <Alert variant="info">The applicant must be eligible and must have qualified or been exempted from the entrance exam.</Alert>}
          <Field label="Date and time" htmlFor="iv-date"><Input id="iv-date" type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} /></Field>
          <Field label="Mode" htmlFor="iv-mode">
            <Select id="iv-mode" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
              <option value="offline">In person</option>
              <option value="online">Online</option>
            </Select>
          </Field>
          <Field label={form.mode === "online" ? "Meeting link" : "Venue"} htmlFor="iv-venue"><Input id="iv-venue" value={form.venue_or_link} onChange={(e) => setForm({ ...form, venue_or_link: e.target.value })} /></Field>
          <Field label="Panel members" htmlFor="iv-panel"><Input id="iv-panel" value={form.panel} onChange={(e) => setForm({ ...form, panel: e.target.value })} /></Field>
          <Field label="Instructions for the applicant" htmlFor="iv-instr"><Textarea id="iv-instr" rows={2} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></Field>
          <Button
            disabled={pending || !canSchedule || form.venue_or_link.trim().length < 3}
            onClick={() =>
              act({
                url: `/admin/applications/${id}/interviews`,
                body: { ...form, scheduled_at: new Date(form.scheduled_at).toISOString(), panel: form.panel || null, instructions: form.instructions || null },
              })
            }
          >
            Schedule and notify applicant
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Interviews</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {data.interviews.length === 0 && <p className="text-sm text-muted-foreground">No interviews yet.</p>}
          {data.interviews.map((i) => {
            const r = result[i.id] ?? { status: i.status === "scheduled" ? "completed" : i.status, score: i.score?.toString() ?? "", remarks: i.remarks ?? "" };
            const set = (patch: Partial<typeof r>) => setResult({ ...result, [i.id]: { ...r, ...patch } });
            return (
              <div key={i.id} className="space-y-2 rounded-md border p-3 text-sm">
                <div className="flex items-center justify-between">
                  <p className="font-medium">{formatDate(i.scheduled_at, true)} · {titleCase(i.mode)}</p>
                  <StatusBadge status={i.status} />
                </div>
                <p className="break-all text-muted-foreground">{i.venue_or_link}</p>
                {i.status !== "cancelled" && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Select value={r.status} onChange={(e) => set({ status: e.target.value })}>
                      {["scheduled", "completed", "absent", "cancelled"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
                    </Select>
                    <Input type="number" placeholder="Score /100" value={r.score} onChange={(e) => set({ score: e.target.value })} />
                    <Button size="sm" disabled={pending} onClick={() => act({ method: "put", url: `/admin/interviews/${i.id}`, body: { status: r.status, score: r.score === "" ? null : Number(r.score), remarks: r.remarks || null } })}>
                      Save result
                    </Button>
                    <Textarea rows={2} className="sm:col-span-3" placeholder="Panel remarks" value={r.remarks} onChange={(e) => set({ remarks: e.target.value })} />
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

function DecisionCard({ id, data, supervisors, act, pending }: TabProps & { supervisors: Supervisor[] }) {
  const app = data.detail.application;
  const d = data.detail.decision;
  const [decision, setDecision] = useState(d?.decision ?? "pending_review");
  const [remarks, setRemarks] = useState(d?.remarks ?? "");
  const [sup, setSup] = useState("");
  return (
    <Card>
      <CardHeader><CardTitle>Decision</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        {d && (
          <p className="text-sm">
            Current: <StatusBadge status={d.decision} /> {d.is_published ? <span className="text-xs text-success">published</span> : <span className="text-xs text-muted-foreground">not published</span>}
          </p>
        )}
        <Field label="Admission decision">
          <Select value={decision} onChange={(e) => setDecision(e.target.value)}>
            {DECISIONS.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}
          </Select>
        </Field>
        <Field label="Remarks"><Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
        <Button className="w-full" disabled={pending || app.status === "enrolled"} onClick={() => act({ url: `/admin/applications/${id}/decision`, body: { decision, remarks: remarks || null } })}>
          Save decision
        </Button>
        <p className="text-xs text-muted-foreground">Applicants are notified when results are published from the Merit List page.</p>
        <div className="border-t pt-3">
          <Field label={`Supervisor allocation${data.detail.allocated_supervisor ? ` (current: ${data.detail.allocated_supervisor})` : ""}`}>
            <Select value={sup} onChange={(e) => setSup(e.target.value)}>
              <option value="">Select supervisor</option>
              {supervisors.map((s) => <option key={s.id} value={s.id} disabled={s.available_vacancies <= 0}>{s.name} ({s.available_vacancies} vacancies)</option>)}
            </Select>
          </Field>
          <Button variant="outline" className="mt-2 w-full" disabled={!sup || pending} onClick={() => act({ url: `/admin/applications/${id}/allocate-supervisor`, body: { supervisor_id: sup } })}>
            Allocate supervisor
          </Button>
        </div>
        <div className="border-t pt-3 text-sm">
          <InfoRow label="Admission fee" value={<StatusBadge status={app.admission_fee_status} />} />
          <InfoRow label="Enrollment no." value={app.enrollment_number} />
          <Button
            variant="success"
            className="mt-2 w-full"
            disabled={pending || app.status === "enrolled" || app.admission_fee_status !== "paid"}
            onClick={() => act({ url: `/admin/applications/${id}/enroll` })}
          >
            Complete enrollment
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
