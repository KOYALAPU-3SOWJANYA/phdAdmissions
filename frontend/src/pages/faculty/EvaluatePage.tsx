import { Link, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, InfoRow, LoadingState, StatusBadge } from "@/components/common";
import { api, errorMessage, openProtectedFile } from "@/lib/api";
import { ACADEMIC_LEVELS, DOCUMENT_TYPES } from "@/lib/constants";
import { asNumber } from "@/lib/form";
import type { Evaluation, FacultyApplication } from "@/lib/types";
import { formatDate, titleCase } from "@/lib/utils";

const schema = z.object({
  score: z.number({ invalid_type_error: "Enter a score" }).min(0, "0 to 100").max(100, "0 to 100"),
  comments: z.string().trim().min(5, "Add your comments"),
  recommendation: z.enum(["recommend", "neutral", "not_recommend"]),
});
type Form = z.infer<typeof schema>;

function EvaluationForm({ ev }: { ev: Evaluation }) {
  const qc = useQueryClient();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { score: ev.score ?? Number.NaN, comments: ev.comments ?? "", recommendation: (ev.recommendation as Form["recommendation"]) ?? "recommend" },
  });
  const submit = async (v: Form) => {
    try {
      await api.post(`/faculty/evaluations/${ev.id}`, v);
      toast.success("Evaluation submitted");
      qc.invalidateQueries({ queryKey: ["faculty-app"] });
      qc.invalidateQueries({ queryKey: ["faculty-assignments"] });
      qc.invalidateQueries({ queryKey: ["faculty-dashboard"] });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <Card className="border-gold/60">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          {titleCase(ev.evaluation_type)} evaluation
          <StatusBadge status={ev.status === "submitted" ? "submitted_eval" : "assigned"} />
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(submit)} className="space-y-3" noValidate>
          <Field label="Score (out of 100)" required error={errors.score?.message}>
            <Input type="number" step="0.5" {...register("score", { setValueAs: asNumber })} />
          </Field>
          <Field label="Recommendation" required>
            <Select {...register("recommendation")}>
              <option value="recommend">Recommend</option>
              <option value="neutral">Neutral</option>
              <option value="not_recommend">Do not recommend</option>
            </Select>
          </Field>
          <Field label="Comments and feedback" required error={errors.comments?.message}>
            <Textarea rows={5} {...register("comments")} />
          </Field>
          <Button type="submit" className="w-full" loading={isSubmitting}>{ev.status === "submitted" ? "Update evaluation" : "Submit evaluation"}</Button>
          {ev.submitted_at && <p className="text-center text-xs text-muted-foreground">Last submitted {formatDate(ev.submitted_at, true)}</p>}
        </form>
      </CardContent>
    </Card>
  );
}

export default function EvaluatePage() {
  const { id = "" } = useParams();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["faculty-app", id],
    queryFn: async () => (await api.get<FacultyApplication>(`/faculty/applications/${id}`)).data,
  });
  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />;

  return (
    <>
      <Link to="/faculty/assignments" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-navy"><ArrowLeft className="h-4 w-4" /> Assigned applicants</Link>
      <h1 className="page-title">{data.applicant_name}</h1>
      <p className="mb-5 text-sm text-muted-foreground">{data.application_number} · {data.program} · {data.category}</p>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader><CardTitle>Research proposal</CardTitle></CardHeader>
            <CardContent>
              <dl className="divide-y">
                <InfoRow label="Research area" value={data.research?.research_area} />
                <InfoRow label="Proposal title" value={data.research?.proposal_title} />
                <InfoRow label="Abstract" value={<span className="whitespace-pre-line font-normal">{data.research?.proposal_abstract}</span>} />
                <InfoRow label="Research interests" value={<span className="font-normal">{data.research?.research_interests}</span>} />
                <InfoRow label="Publications" value={<span className="whitespace-pre-line font-normal">{data.research?.publications}</span>} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Academic record</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Level</TableHead><TableHead>Degree</TableHead><TableHead>Institution</TableHead><TableHead>Year</TableHead><TableHead>Score</TableHead></TableRow></TableHeader>
                <TableBody>
                  {data.academic_records.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{ACADEMIC_LEVELS[r.level]}</TableCell><TableCell>{r.degree}</TableCell><TableCell>{r.institution}</TableCell>
                      <TableCell>{r.year_of_passing}</TableCell><TableCell>{r.score}{r.score_type === "percentage" ? "%" : " CGPA"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="mt-4 space-y-1 text-sm">
                <p className="font-medium">Entrance exam: <StatusBadge status={data.exam_status} /> {data.exam_score !== null && <span className="ml-1">normalised score {data.exam_score}</span>}</p>
                {data.entrance_exams.map((e) => (
                  <p key={e.id} className="text-muted-foreground">{e.exam_name} {e.exam_year}: {e.exemption_claimed ? "exemption claimed" : `${e.score ?? "-"}${e.max_score ? ` / ${e.max_score}` : ""}`}</p>
                ))}
                {data.employments.map((e) => <p key={e.id} className="text-muted-foreground">{e.designation}, {e.organization}</p>)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Documents</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {data.documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded-md border p-2.5 text-sm">
                  <span>{DOCUMENT_TYPES[d.doc_type]}</span>
                  <Button size="sm" variant="ghost" onClick={() => openProtectedFile(`/faculty/documents/${d.id}/file`).catch((e) => toast.error(errorMessage(e)))}><Eye /> View</Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-5">
          {data.my_evaluations.map((ev) => <EvaluationForm key={ev.id} ev={ev} />)}
          {data.interviews.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Interview</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {data.interviews.map((i) => (
                  <div key={i.id}>
                    <p className="font-medium">{formatDate(i.scheduled_at, true)} <StatusBadge status={i.status} /></p>
                    <p className="break-all text-muted-foreground">{titleCase(i.mode)} · {i.venue_or_link}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
