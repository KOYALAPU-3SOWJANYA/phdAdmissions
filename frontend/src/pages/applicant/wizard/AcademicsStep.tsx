import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ACADEMIC_LEVELS } from "@/lib/constants";
import { asNumber } from "@/lib/form";
import { StepActions, StepError, useStepSave, type StepProps } from "./shared";

const year = new Date().getFullYear();

const record = z
  .object({
    level: z.string().min(1, "Select level"),
    degree: z.string().trim().min(2, "Enter degree"),
    specialization: z.string().trim().optional(),
    institution: z.string().trim().min(2, "Enter institution"),
    board_university: z.string().trim().optional(),
    year_of_passing: z.number({ invalid_type_error: "Enter year" }).int().min(1970, "Invalid year").max(year + 1, "Invalid year"),
    score: z.number({ invalid_type_error: "Enter score" }).positive("Enter score").max(100, "Maximum is 100"),
    score_type: z.enum(["percentage", "cgpa"]),
  })
  .refine((r) => r.score_type !== "cgpa" || r.score <= 10, { message: "CGPA must be out of 10", path: ["score"] });

const schema = z
  .object({ records: z.array(record).min(1) })
  .refine((v) => v.records.some((r) => r.level === "masters"), { message: "Add your Master's degree", path: ["records"] })
  .refine((v) => v.records.some((r) => r.level === "bachelors"), { message: "Add your Bachelor's degree", path: ["records"] });
type Form = z.infer<typeof schema>;

const blank = (level: string): Form["records"][number] => ({
  level,
  degree: "",
  specialization: "",
  institution: "",
  board_university: "",
  year_of_passing: Number.NaN,
  score: Number.NaN,
  score_type: "percentage",
});

export function AcademicsStep({ detail, goTo, step }: StepProps) {
  const existing = detail.application.academic_records;
  const { save, error, setIntent } = useStepSave(step, goTo);
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      records: existing.length
        ? existing.map((r) => ({ ...r, specialization: r.specialization ?? "", board_university: r.board_university ?? "" }))
        : [blank("ssc"), blank("intermediate"), blank("bachelors"), blank("masters")],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "records" });

  const submit = (v: Form) =>
    save("/applicant/application/academics", {
      records: v.records.map((r) => ({ ...r, specialization: r.specialization || null, board_university: r.board_university || null })),
    });

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <StepError error={error} />
      {errors.records?.root?.message || errors.records?.message ? (
        <p className="mb-3 text-sm text-destructive">{errors.records?.root?.message ?? errors.records?.message}</p>
      ) : null}
      <div className="space-y-4">
        {fields.map((f, i) => {
          const e = errors.records?.[i];
          return (
            <div key={f.id} className="rounded-lg border bg-muted/20 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold text-navy">Qualification {i + 1}</p>
                {fields.length > 1 && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => remove(i)}>
                    <Trash2 className="text-destructive" /> Remove
                  </Button>
                )}
              </div>
              <div className="grid gap-3 md:grid-cols-4">
                <Field label="Level" required error={e?.level?.message}>
                  <Select {...register(`records.${i}.level`)}>
                    {Object.entries(ACADEMIC_LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </Select>
                </Field>
                <Field label="Degree / Course" required error={e?.degree?.message}>
                  <Input placeholder="e.g. M.Tech" {...register(`records.${i}.degree`)} />
                </Field>
                <Field label="Specialization">
                  <Input {...register(`records.${i}.specialization`)} />
                </Field>
                <Field label="Year of passing" required error={e?.year_of_passing?.message}>
                  <Input type="number" {...register(`records.${i}.year_of_passing`, { setValueAs: asNumber })} />
                </Field>
                <Field label="Institution" required error={e?.institution?.message} className="md:col-span-2">
                  <Input {...register(`records.${i}.institution`)} />
                </Field>
                <Field label="Board / University" className="md:col-span-2">
                  <Input {...register(`records.${i}.board_university`)} />
                </Field>
                <Field label="Score type" required>
                  <Select {...register(`records.${i}.score_type`)}>
                    <option value="percentage">Percentage</option>
                    <option value="cgpa">CGPA (out of 10)</option>
                  </Select>
                </Field>
                <Field label="Score" required error={e?.score?.message}>
                  <Input type="number" step="0.01" {...register(`records.${i}.score`, { setValueAs: asNumber })} />
                </Field>
              </div>
            </div>
          );
        })}
      </div>
      <Button type="button" variant="outline" className="mt-4" onClick={() => append(blank("other"))} disabled={fields.length >= 10}>
        <Plus /> Add qualification
      </Button>
      <StepActions step={step} goTo={goTo} submitting={isSubmitting} setIntent={setIntent} />
    </form>
  );
}
