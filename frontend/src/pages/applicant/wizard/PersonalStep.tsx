import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useOverview } from "@/hooks/queries";
import { useAuth } from "@/lib/auth";
import { CATEGORIES, GENDERS, ID_PROOFS } from "@/lib/constants";
import { formatMoney } from "@/lib/utils";
import { StepActions, StepError, useStepSave, type StepProps } from "./shared";

const schema = z.object({
  program_id: z.string().min(1, "Select a programme"),
  date_of_birth: z.string().min(1, "Enter your date of birth"),
  gender: z.string().min(1, "Select gender"),
  nationality: z.string().trim().min(2, "Enter nationality"),
  category: z.string().min(1, "Select category"),
  is_pwd: z.boolean(),
  father_name: z.string().trim().min(2, "Enter father's name"),
  mother_name: z.string().trim().optional(),
  id_proof_type: z.string().min(1, "Select ID proof"),
  id_proof_last4: z.string().regex(/^[A-Za-z0-9]{4}$/, "Enter exactly the last 4 characters"),
});
type Form = z.infer<typeof schema>;

export function PersonalStep({ detail, goTo, step }: StepProps) {
  const { user } = useAuth();
  const { data: overview } = useOverview();
  const a = detail.application.applicant;
  const { save, error, setIntent } = useStepSave(step, goTo);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      program_id: detail.application.program?.id ?? "",
      date_of_birth: a.date_of_birth ?? "",
      gender: a.gender ?? "",
      nationality: a.nationality ?? "Indian",
      category: a.category ?? "",
      is_pwd: a.is_pwd,
      father_name: a.father_name ?? "",
      mother_name: a.mother_name ?? "",
      id_proof_type: a.id_proof_type ?? "",
      id_proof_last4: a.id_proof_last4 ?? "",
    },
  });
  const programs = (overview?.programs ?? []).filter((p) => p.cycle_id === detail.application.cycle.id);
  const selected = programs.find((p) => p.id === watch("program_id"));
  const paid = detail.application.payment_status === "paid";

  return (
    <form onSubmit={handleSubmit((v) => save("/applicant/application/personal", { ...v, mother_name: v.mother_name || null }))} noValidate>
      <StepError error={error} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="PhD programme" htmlFor="program_id" required error={errors.program_id?.message} className="md:col-span-2"
          hint={paid ? "The fee is paid, so the programme is locked." : selected ? `${selected.department.name} · ${selected.total_seats} seats · Fee ${formatMoney(selected.application_fee)} (reserved ${formatMoney(selected.reserved_application_fee)})` : undefined}>
          <Select id="program_id" disabled={paid} aria-invalid={!!errors.program_id} {...register("program_id")}>
            <option value="">Select programme</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Full name" hint="As registered. Change it from My Profile.">
          <Input value={user?.full_name ?? ""} disabled />
        </Field>
        <Field label="Date of birth" htmlFor="dob" required error={errors.date_of_birth?.message}>
          <Input id="dob" type="date" aria-invalid={!!errors.date_of_birth} {...register("date_of_birth")} />
        </Field>
        <Field label="Gender" htmlFor="gender" required error={errors.gender?.message}>
          <Select id="gender" aria-invalid={!!errors.gender} {...register("gender")}>
            <option value="">Select</option>
            {GENDERS.map((g) => <option key={g}>{g}</option>)}
          </Select>
        </Field>
        <Field label="Category" htmlFor="category" required error={errors.category?.message} hint="Reserved categories need a valid certificate">
          <Select id="category" aria-invalid={!!errors.category} {...register("category")}>
            <option value="">Select</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Nationality" htmlFor="nationality" required error={errors.nationality?.message}>
          <Input id="nationality" aria-invalid={!!errors.nationality} {...register("nationality")} />
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-navy" {...register("is_pwd")} /> Person with disability (PwD)
        </label>
        <Field label="Father's name" htmlFor="father" required error={errors.father_name?.message}>
          <Input id="father" aria-invalid={!!errors.father_name} {...register("father_name")} />
        </Field>
        <Field label="Mother's name" htmlFor="mother">
          <Input id="mother" {...register("mother_name")} />
        </Field>
        <Field label="Identity proof" htmlFor="idp" required error={errors.id_proof_type?.message}>
          <Select id="idp" aria-invalid={!!errors.id_proof_type} {...register("id_proof_type")}>
            <option value="">Select</option>
            {ID_PROOFS.map((p) => <option key={p}>{p}</option>)}
          </Select>
        </Field>
        <Field label="Last 4 characters of ID number" htmlFor="idl" required error={errors.id_proof_last4?.message} hint="For your security we never store the full ID number">
          <Input id="idl" maxLength={4} aria-invalid={!!errors.id_proof_last4} {...register("id_proof_last4")} />
        </Field>
      </div>
      <StepActions step={step} goTo={goTo} submitting={isSubmitting} setIntent={setIntent} />
    </form>
  );
}
