import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { SupervisorPublic } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StepActions, StepError, useStepSave, type StepProps } from "./shared";

export function ResearchStep({ detail, goTo, step }: StepProps) {
  const program = detail.application.program;
  const r = detail.application.research;
  const maxPrefs = detail.application.cycle.max_supervisor_preferences;
  const proposalRequired = program?.proposal_required ?? false;
  const { save, error, setIntent } = useStepSave(step, goTo);
  const [prefs, setPrefs] = useState<string[]>(detail.preferences.map((p) => p.supervisor_id));

  const schema = z
    .object({
      research_area: z.string().trim().min(2, "Enter your research area"),
      research_interests: z.string().trim().min(10, "Describe your research interests (at least 10 characters)"),
      proposal_title: z.string().trim().optional(),
      proposal_abstract: z.string().trim().optional(),
      publications: z.string().trim().optional(),
    })
    .superRefine((v, ctx) => {
      if (proposalRequired && !v.proposal_title) ctx.addIssue({ code: "custom", path: ["proposal_title"], message: "Proposal title is required for this programme" });
      if (proposalRequired && !v.proposal_abstract) ctx.addIssue({ code: "custom", path: ["proposal_abstract"], message: "Proposal abstract is required for this programme" });
    });
  type Form = z.infer<typeof schema>;

  const { data: supervisors = [] } = useQuery({
    queryKey: ["supervisors", program?.department_id],
    queryFn: async () => (await api.get<SupervisorPublic[]>("/public/supervisors", { params: { department_id: program?.department_id } })).data,
    enabled: !!program,
  });

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      research_area: r?.research_area ?? "",
      research_interests: r?.research_interests ?? "",
      proposal_title: r?.proposal_title ?? "",
      proposal_abstract: r?.proposal_abstract ?? "",
      publications: r?.publications ?? "",
    },
  });

  if (!program) return <Alert variant="warning">Select your programme in Step 1 first.</Alert>;

  const toggle = (id: string) =>
    setPrefs((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= maxPrefs ? p : [...p, id]));

  const submit = (v: Form) =>
    save("/applicant/application/research", {
      research_area: v.research_area,
      research_interests: v.research_interests,
      proposal_title: v.proposal_title || null,
      proposal_abstract: v.proposal_abstract || null,
      publications: v.publications || null,
      supervisor_preferences: prefs,
    });

  return (
    <form onSubmit={handleSubmit(submit)} noValidate>
      <StepError error={error} />
      <div className="grid gap-4">
        <Field label="Research area" htmlFor="area" required error={errors.research_area?.message}>
          <Input id="area" list="areas" aria-invalid={!!errors.research_area} {...register("research_area")} />
          <datalist id="areas">
            {program.department.research_areas.map((a) => <option key={a} value={a} />)}
          </datalist>
        </Field>
        <Field label="Research interests" htmlFor="ri" required error={errors.research_interests?.message}>
          <Textarea id="ri" rows={4} aria-invalid={!!errors.research_interests} {...register("research_interests")} />
        </Field>
        <Field label="Research proposal title" htmlFor="pt" required={proposalRequired} error={errors.proposal_title?.message}>
          <Input id="pt" aria-invalid={!!errors.proposal_title} {...register("proposal_title")} />
        </Field>
        <Field label="Proposal abstract" htmlFor="pa" required={proposalRequired} error={errors.proposal_abstract?.message} hint="Up to 5000 characters. Upload the full proposal in the Document Upload step.">
          <Textarea id="pa" rows={6} aria-invalid={!!errors.proposal_abstract} {...register("proposal_abstract")} />
        </Field>
        <Field label="Publications (if any)" htmlFor="pub">
          <Textarea id="pub" rows={3} placeholder="One per line" {...register("publications")} />
        </Field>

        <div>
          <p className="text-sm font-medium">Preferred research supervisors <span className="font-normal text-muted-foreground">(optional, up to {maxPrefs}, in order of preference)</span></p>
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {supervisors.map((s) => {
              const rank = prefs.indexOf(s.id);
              return (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => toggle(s.id)}
                  className={cn("rounded-lg border bg-white p-3 text-left transition-colors hover:border-secondary", rank >= 0 && "border-secondary bg-blue-50/50")}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">{s.designation} · {s.specialization}</p>
                    </div>
                    {rank >= 0 ? <Badge variant="info">Choice {rank + 1}</Badge> : <Badge variant={s.available_vacancies > 0 ? "success" : "muted"}>{s.available_vacancies} vacancies</Badge>}
                  </div>
                  {s.research_interests && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{s.research_interests}</p>}
                </button>
              );
            })}
            {supervisors.length === 0 && <p className="text-sm text-muted-foreground">No supervisors listed for this department yet.</p>}
          </div>
        </div>
      </div>
      <StepActions step={step} goTo={goTo} submitting={isSubmitting} setIntent={setIntent} />
    </form>
  );
}
