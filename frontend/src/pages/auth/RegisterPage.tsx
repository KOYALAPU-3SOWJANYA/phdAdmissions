import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api";
import { AuthShell } from "./AuthShell";
import { mobileRule, passwordRule } from "./schemas";

const schema = z
  .object({
    full_name: z.string().trim().min(3, "Enter your full name as in certificates"),
    email: z.string().email("Enter a valid email"),
    mobile: mobileRule,
    password: passwordRule,
    confirm_password: z.string(),
  })
  .refine((v) => v.password === v.confirm_password, { message: "Passwords do not match", path: ["confirm_password"] });
type Form = z.infer<typeof schema>;

export default function RegisterPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: Form) => {
    setError(null);
    try {
      const { data } = await api.post("/auth/register", values);
      toast.success(data.message);
      navigate(`/verify-email?email=${encodeURIComponent(values.email)}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <AuthShell
      title="Create applicant account"
      description="Register once and use the same account to apply and track your application."
      footer={<>Already registered? <Link to="/login" className="font-medium text-secondary hover:underline">Sign in</Link></>}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {error && <Alert variant="destructive">{error}</Alert>}
        <Field label="Full name" htmlFor="full_name" required error={errors.full_name?.message}>
          <Input id="full_name" autoComplete="name" aria-invalid={!!errors.full_name} {...register("full_name")} />
        </Field>
        <Field label="Email address" htmlFor="email" required error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label="Mobile number" htmlFor="mobile" required error={errors.mobile?.message}>
          <Input id="mobile" inputMode="tel" placeholder="9876543210" aria-invalid={!!errors.mobile} {...register("mobile")} />
        </Field>
        <Field label="Password" htmlFor="password" required error={errors.password?.message} hint="8+ characters with upper and lower case letters, a number and a symbol">
          <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
        </Field>
        <Field label="Confirm password" htmlFor="confirm_password" required error={errors.confirm_password?.message}>
          <Input id="confirm_password" type="password" autoComplete="new-password" aria-invalid={!!errors.confirm_password} {...register("confirm_password")} />
        </Field>
        <Button type="submit" variant="gold" className="w-full" loading={isSubmitting}>Register</Button>
      </form>
    </AuthShell>
  );
}
