import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import { StepActions, StepError, useStepSave, type StepProps } from "./shared";

const schema = z.object({
  address_line: z.string().trim().min(5, "Enter your full address"),
  city: z.string().trim().min(2, "Enter city"),
  state: z.string().trim().min(2, "Enter state"),
  pincode: z.string().regex(/^[0-9A-Za-z -]{4,12}$/, "Enter a valid PIN code"),
  country: z.string().trim().min(2, "Enter country"),
  alternate_mobile: z.union([z.literal(""), z.string().regex(/^\+?[0-9]{10,15}$/, "Enter a valid mobile number")]),
});
type Form = z.infer<typeof schema>;

export function ContactStep({ detail, goTo, step }: StepProps) {
  const { user } = useAuth();
  const a = detail.application.applicant;
  const { save, error, setIntent } = useStepSave(step, goTo);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      address_line: a.address_line ?? "",
      city: a.city ?? "",
      state: a.state ?? "",
      pincode: a.pincode ?? "",
      country: a.country ?? "India",
      alternate_mobile: a.alternate_mobile ?? "",
    },
  });

  return (
    <form onSubmit={handleSubmit((v) => save("/applicant/application/contact", { ...v, alternate_mobile: v.alternate_mobile || null }))} noValidate>
      <StepError error={error} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Email address"><Input value={user?.email ?? ""} disabled /></Field>
        <Field label="Mobile number"><Input value={user?.mobile ?? ""} disabled /></Field>
        <Field label="Address for communication" htmlFor="addr" required error={errors.address_line?.message} className="md:col-span-2">
          <Textarea id="addr" rows={3} aria-invalid={!!errors.address_line} {...register("address_line")} />
        </Field>
        <Field label="City" htmlFor="city" required error={errors.city?.message}>
          <Input id="city" aria-invalid={!!errors.city} {...register("city")} />
        </Field>
        <Field label="State" htmlFor="state" required error={errors.state?.message}>
          <Input id="state" aria-invalid={!!errors.state} {...register("state")} />
        </Field>
        <Field label="PIN code" htmlFor="pin" required error={errors.pincode?.message}>
          <Input id="pin" aria-invalid={!!errors.pincode} {...register("pincode")} />
        </Field>
        <Field label="Country" htmlFor="country" required error={errors.country?.message}>
          <Input id="country" aria-invalid={!!errors.country} {...register("country")} />
        </Field>
        <Field label="Alternate mobile" htmlFor="alt" error={errors.alternate_mobile?.message}>
          <Input id="alt" inputMode="tel" aria-invalid={!!errors.alternate_mobile} {...register("alternate_mobile")} />
        </Field>
      </div>
      <StepActions step={step} goTo={goTo} submitting={isSubmitting} setIntent={setIntent} />
    </form>
  );
}
