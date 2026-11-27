import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Briefcase, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StepActions, StepError, useStepSave, type StepProps } from "./shared";

const job = z
  .object({
    organization: z.string().trim().min(2, "Enter organization"),
    designation: z.string().trim().min(2, "Enter designation"),
    from_date: z.string().min(1, "Enter start date"),
    to_date: z.string().optional(),
    is_current: z.boolean(),
    description: z.string().trim().optional(),
  })
  .superRefine((j, ctx) => {
    if (!j.is_current && !j.to_date) ctx.addIssue({ code: "custom", path: ["to_date"], message: "Enter end date or tick current job" });
    if (j.to_date && j.from_date && j.to_date < j.from_date) ctx.addIssue({ code: "custom", path: ["to_date"], message: "End date is before start date" });
  });
const schema = z.object({ employments: z.array(job).max(10) });
type Form = z.infer<typeof schema>;

const blank: Form["employments"][number] = { organization: "", designation: "", from_date: "", to_date: "", is_current: false, description: "" };

export function EmploymentStep({ detail, goTo, step }: StepProps) {
  const { save, error, setIntent } = useStepSave(step, goTo);
  const { register, control, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      employments: detail.application.employments.map((e) => ({ ...e, to_date: e.to_date ?? "", description: e.description ?? "" })),
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "employments" });

  const submit = (v: Form) =>
    save("/applicant/application/employment", {
      employments: v.employments.map((e) => ({ ...e, to_date: e.is_current ? null : e.to_date || null, description: e.description || null })),
    });

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <StepError error={error} />
      <p className="mb-4 text-sm text-muted-foreground">
        Optional for full time applicants. Part time applicants should add their current employment. If you add experience, an experience certificate becomes a required document.
      </p>
      {fields.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed bg-white py-8 text-sm text-muted-foreground">
          <Briefcase className="h-6 w-6" /> No employment added. Click Save & Next if you have no work experience.
        </div>
      )}
      <div className="space-y-4">
        {fields.map((f, i) => {
          const e = errors.employments?.[i];
          const current = watch(`employments.${i}.is_current`);
          return (
            <div key={f.id} className="rounded-lg border bg-muted/20 p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold text-navy">Employment {i + 1}</p>
                <Button type="button" size="sm" variant="ghost" onClick={() => remove(i)}><Trash2 className="text-destructive" /> Remove</Button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Organization" required error={e?.organization?.message}><Input {...register(`employments.${i}.organization`)} /></Field>
                <Field label="Designation" required error={e?.designation?.message}><Input {...register(`employments.${i}.designation`)} /></Field>
                <Field label="From" required error={e?.from_date?.message}><Input type="date" {...register(`employments.${i}.from_date`)} /></Field>
                <Field label="To" required={!current} error={e?.to_date?.message}><Input type="date" disabled={current} {...register(`employments.${i}.to_date`)} /></Field>
                <label className="flex items-center gap-2 text-sm md:col-span-2">
                  <input type="checkbox" className="h-4 w-4 accent-navy" {...register(`employments.${i}.is_current`)} /> I currently work here
                </label>
                <Field label="Role description" className="md:col-span-2"><Textarea rows={2} {...register(`employments.${i}.description`)} /></Field>
              </div>
            </div>
          );
        })}
      </div>
      <Button type="button" variant="outline" className="mt-4" onClick={() => append(blank)} disabled={fields.length >= 10}>
        <Plus /> Add employment
      </Button>
      <StepActions step={step} goTo={goTo} submitting={isSubmitting} setIntent={setIntent} />
    </form>
  );
}
