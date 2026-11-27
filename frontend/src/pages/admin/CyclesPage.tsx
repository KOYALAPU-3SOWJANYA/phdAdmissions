import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/common";
import { api, errorMessage } from "@/lib/api";
import { DOCUMENT_TYPES } from "@/lib/constants";
import { asNumber } from "@/lib/form";
import type { Cycle } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { useSave } from "./useCrud";

const schema = z
  .object({
    name: z.string().trim().min(3, "Enter name"),
    academic_year: z.string().regex(/^\d{4}-\d{2}$/, "Format 2026-27"),
    code: z.string().regex(/^[A-Z0-9]{2,10}$/, "2 to 10 capital letters or digits"),
    description: z.string().optional(),
    eligibility_criteria: z.string().optional(),
    start_date: z.string().min(1, "Required"),
    end_date: z.string().min(1, "Required"),
    is_active: z.boolean(),
    important_dates: z.array(z.object({ label: z.string().trim().min(1, "Label"), date: z.string().min(1, "Date") })),
    required_documents: z.array(z.string()),
    exam_weight: z.number({ invalid_type_error: "Number" }).min(0).max(100),
    proposal_weight: z.number({ invalid_type_error: "Number" }).min(0).max(100),
    interview_weight: z.number({ invalid_type_error: "Number" }).min(0).max(100),
    max_supervisor_preferences: z.number({ invalid_type_error: "Number" }).int().min(1).max(5),
  })
  .refine((v) => v.end_date >= v.start_date, { message: "End date must be after start date", path: ["end_date"] })
  .refine((v) => Math.round((v.exam_weight + v.proposal_weight + v.interview_weight) * 100) === 10000, { message: "Weights must add up to 100", path: ["interview_weight"] });
type Form = z.infer<typeof schema>;

export default function CyclesPage() {
  const [editing, setEditing] = useState<Cycle | null | "new">(null);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["admin-cycles"], queryFn: async () => (await api.get<Cycle[]>("/admin/cycles")).data });
  const save = useSave<Cycle>(["admin-cycles"], "/admin/cycles", () => setEditing(null));
  const current = editing && editing !== "new" ? editing : null;
  const { register, control, handleSubmit, reset, formState: { errors } } = useForm<Form>({ resolver: zodResolver(schema) });
  const dates = useFieldArray({ control, name: "important_dates" });

  const open = (c: Cycle | "new") => {
    const x = c === "new" ? null : c;
    reset({
      name: x?.name ?? "",
      academic_year: x?.academic_year ?? "",
      code: x?.code ?? "",
      description: x?.description ?? "",
      eligibility_criteria: x?.eligibility_criteria ?? "",
      start_date: x?.start_date ?? "",
      end_date: x?.end_date ?? "",
      is_active: x?.is_active ?? false,
      important_dates: x?.important_dates ?? [],
      required_documents: x?.required_documents ?? ["photo", "signature", "id_proof", "ssc", "intermediate", "bachelors", "masters", "marks_memo"],
      exam_weight: x?.exam_weight ?? 50,
      proposal_weight: x?.proposal_weight ?? 20,
      interview_weight: x?.interview_weight ?? 30,
      max_supervisor_preferences: x?.max_supervisor_preferences ?? 3,
    });
    setEditing(c);
  };

  return (
    <>
      <PageHeader title="Admission cycles" description="Configure admission years, deadlines, required documents and selection weights. Only one cycle is active at a time." actions={<Button onClick={() => open("new")}><Plus /> New cycle</Button>} />
      {isLoading ? <LoadingState /> : error ? <ErrorState message={errorMessage(error)} onRetry={() => refetch()} /> : (
        <Card><CardContent className="p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Cycle</TableHead><TableHead>Code</TableHead><TableHead>Applications window</TableHead><TableHead>Weights (exam / proposal / interview)</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data?.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="font-mono">{c.code}</TableCell>
                  <TableCell>{formatDate(c.start_date)} to {formatDate(c.end_date)}</TableCell>
                  <TableCell>{c.exam_weight} / {c.proposal_weight} / {c.interview_weight}</TableCell>
                  <TableCell><StatusBadge status={c.is_active ? "open" : "closed"} /></TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => open(c)}><Pencil /> Edit</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>{current ? "Edit admission cycle" : "New admission cycle"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit((v) => save.mutate({ id: current?.id, body: { ...v, description: v.description || null, eligibility_criteria: v.eligibility_criteria || null } }))} className="grid gap-3 md:grid-cols-3" noValidate>
            <Field label="Name" required error={errors.name?.message} className="md:col-span-3"><Input {...register("name")} placeholder="PhD Admissions 2027-28" /></Field>
            <Field label="Academic year" required error={errors.academic_year?.message}><Input {...register("academic_year")} placeholder="2027-28" /></Field>
            <Field label="Code (used in application numbers)" required error={errors.code?.message}><Input {...register("code")} placeholder="2027" /></Field>
            <Field label="Max supervisor preferences" error={errors.max_supervisor_preferences?.message}><Input type="number" {...register("max_supervisor_preferences", { setValueAs: asNumber })} /></Field>
            <Field label="Applications open" required error={errors.start_date?.message}><Input type="date" {...register("start_date")} /></Field>
            <Field label="Last date" required error={errors.end_date?.message}><Input type="date" {...register("end_date")} /></Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-navy" {...register("is_active")} /> Active cycle</label>
            <Field label="Exam weight %" error={errors.exam_weight?.message}><Input type="number" {...register("exam_weight", { setValueAs: asNumber })} /></Field>
            <Field label="Proposal weight %" error={errors.proposal_weight?.message}><Input type="number" {...register("proposal_weight", { setValueAs: asNumber })} /></Field>
            <Field label="Interview weight %" error={errors.interview_weight?.message}><Input type="number" {...register("interview_weight", { setValueAs: asNumber })} /></Field>
            <Field label="Description" className="md:col-span-3"><Textarea rows={2} {...register("description")} /></Field>
            <Field label="Eligibility criteria (one per line)" className="md:col-span-3"><Textarea rows={4} {...register("eligibility_criteria")} /></Field>
            <div className="md:col-span-3">
              <p className="mb-2 text-sm font-medium">Required documents</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {Object.entries(DOCUMENT_TYPES).map(([code, label]) => (
                  <label key={code} className="flex items-center gap-2 text-sm"><input type="checkbox" value={code} className="h-4 w-4 accent-navy" {...register("required_documents")} /> {label}</label>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Caste, income, scorecard, experience and proposal documents are added automatically when they apply to an applicant.</p>
            </div>
            <div className="md:col-span-3">
              <div className="mb-2 flex items-center justify-between"><p className="text-sm font-medium">Important dates</p><Button type="button" size="sm" variant="outline" onClick={() => dates.append({ label: "", date: "" })}><Plus /> Add date</Button></div>
              <div className="space-y-2">
                {dates.fields.map((f, i) => (
                  <div key={f.id} className="flex gap-2">
                    <Input placeholder="Label" {...register(`important_dates.${i}.label`)} />
                    <Input type="date" className="w-44" {...register(`important_dates.${i}.date`)} />
                    <Button type="button" size="icon" variant="ghost" onClick={() => dates.remove(i)}><Trash2 className="text-destructive" /></Button>
                  </div>
                ))}
              </div>
            </div>
            <Button type="submit" className="md:col-span-3" loading={save.isPending}>Save cycle</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
