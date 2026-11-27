import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EXAMS } from "@/lib/constants";
import { asNumber, asOptionalNumber } from "@/lib/form";
import { StepActions, StepError, useStepSave, type StepProps } from "./shared";

const exam = z
  .object({
    exam_name: z.string().min(1, "Select exam"),
    roll_number: z.string().trim().optional(),
    exam_year: z.number({ invalid_type_error: "Enter year" }).int().min(2000, "Invalid year").max(new Date().getFullYear() + 1, "Invalid year"),
    score: z.number({ invalid_type_error: "Enter a number" }).min(0).nullable(),
    max_score: z.number({ invalid_type_error: "Enter a number" }).positive().nullable(),
    rank: z.number({ invalid_type_error: "Enter a number" }).int().positive().nullable(),
    valid_till: z.string().optional(),
    exemption_claimed: z.boolean(),
    exemption_reason: z.string().trim().optional(),
  })
  .superRefine((e, ctx) => {
    if (e.exemption_claimed && !e.exemption_reason) ctx.addIssue({ code: "custom", path: ["exemption_reason"], message: "Give the reason for exemption" });
    if (!e.exemption_claimed && e.score === null) ctx.addIssue({ code: "custom", path: ["score"], message: "Enter your score" });
    if (e.score !== null && e.max_score !== null && e.score > e.max_score) ctx.addIssue({ code: "custom", path: ["score"], message: "Score is above maximum" });
  });
const schema = z.object({ exams: z.array(exam).min(1, "Add at least one exam") });
type Form = z.infer<typeof schema>;

const blank: Form["exams"][number] = {
  exam_name: "",
  roll_number: "",
  exam_year: Number.NaN,
  score: null,
  max_score: null,
  rank: null,
  valid_till: "",
  exemption_claimed: false,
  exemption_reason: "",
};

export function ExamsStep({ detail, goTo, step }: StepProps) {
  const { save, error, setIntent } = useStepSave(step, goTo);
  const existing = detail.application.entrance_exams;
  const { register, control, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      exams: existing.length
        ? existing.map((e) => ({ ...e, roll_number: e.roll_number ?? "", valid_till: e.valid_till ?? "", exemption_reason: e.exemption_reason ?? "" }))
        : [blank],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "exams" });

  const submit = (v: Form) =>
    save("/applicant/application/exams", {
      exams: v.exams.map((e) => ({
        ...e,
        roll_number: e.roll_number || null,
        valid_till: e.valid_till || null,
        exemption_reason: e.exemption_claimed ? e.exemption_reason || null : null,
      })),
    });

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <StepError error={error} />
      <p className="mb-4 text-sm text-muted-foreground">
        Add your qualifying national exam (NET, GATE etc.) or the University Entrance Test. NET JRF holders can claim an exemption from the entrance test.
      </p>
      <div className="space-y-4">
        {fields.map((f, i) => {
          const e = errors.exams?.[i];
          const exempt = watch(`exams.${i}.exemption_claimed`);
          return (
            <div key={f.id} className="rounded-lg border bg-muted/20 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold text-navy">Exam {i + 1}</p>
                {fields.length > 1 && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => remove(i)}><Trash2 className="text-destructive" /> Remove</Button>
                )}
              </div>
              <div className="grid gap-3 md:grid-cols-4">
                <Field label="Exam" required error={e?.exam_name?.message}>
                  <Select {...register(`exams.${i}.exam_name`)}>
                    <option value="">Select</option>
                    {EXAMS.map((x) => <option key={x}>{x}</option>)}
                  </Select>
                </Field>
                <Field label="Year" required error={e?.exam_year?.message}>
                  <Input type="number" {...register(`exams.${i}.exam_year`, { setValueAs: asNumber })} />
                </Field>
                <Field label="Roll / Registration no.">
                  <Input {...register(`exams.${i}.roll_number`)} />
                </Field>
                <Field label="Valid till">
                  <Input type="date" {...register(`exams.${i}.valid_till`)} />
                </Field>
                <label className="flex items-center gap-2 text-sm md:col-span-4">
                  <input type="checkbox" className="h-4 w-4 accent-navy" {...register(`exams.${i}.exemption_claimed`)} /> I am claiming exemption from the entrance test with this qualification
                </label>
                <Field label="Score" required={!exempt} error={e?.score?.message}>
                  <Input type="number" step="0.01" {...register(`exams.${i}.score`, { setValueAs: asOptionalNumber })} />
                </Field>
                <Field label="Maximum score" error={e?.max_score?.message}>
                  <Input type="number" step="0.01" {...register(`exams.${i}.max_score`, { setValueAs: asOptionalNumber })} />
                </Field>
                <Field label="Rank" error={e?.rank?.message}>
                  <Input type="number" {...register(`exams.${i}.rank`, { setValueAs: asOptionalNumber })} />
                </Field>
                {exempt && (
                  <Field label="Reason for exemption" required error={e?.exemption_reason?.message} className="md:col-span-4">
                    <Textarea rows={2} {...register(`exams.${i}.exemption_reason`)} />
                  </Field>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <Button type="button" variant="outline" className="mt-4" onClick={() => append(blank)} disabled={fields.length >= 5}>
        <Plus /> Add exam
      </Button>
      <StepActions step={step} goTo={goTo} submitting={isSubmitting} setIntent={setIntent} />
    </form>
  );
}
