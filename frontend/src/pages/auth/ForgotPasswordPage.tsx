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
import { otpRule, passwordRule } from "./schemas";

const emailSchema = z.object({ email: z.string().email("Enter a valid email") });
const resetSchema = z
  .object({ code: otpRule, new_password: passwordRule, confirm: z.string() })
  .refine((v) => v.new_password === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const emailForm = useForm<z.infer<typeof emailSchema>>({ resolver: zodResolver(emailSchema) });
  const resetForm = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) });

  const sendOtp = async (v: z.infer<typeof emailSchema>) => {
    setError(null);
    try {
      const { data } = await api.post("/auth/forgot-password", v);
      toast.success(data.message);
      setEmail(v.email);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const reset = async (v: z.infer<typeof resetSchema>) => {
    setError(null);
    try {
      const { data } = await api.post("/auth/reset-password", { email, code: v.code, new_password: v.new_password });
      toast.success(data.message);
      navigate("/login", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <AuthShell
      title="Reset password"
      description={email ? `Enter the OTP sent to ${email} and choose a new password.` : "We will email you an OTP to reset your password."}
      footer={<Link to="/login" className="text-secondary hover:underline">Back to sign in</Link>}
    >
      {error && <Alert variant="destructive" className="mb-4">{error}</Alert>}
      {!email ? (
        <form onSubmit={emailForm.handleSubmit(sendOtp)} className="space-y-4" noValidate>
          <Field label="Email address" htmlFor="email" error={emailForm.formState.errors.email?.message}>
            <Input id="email" type="email" {...emailForm.register("email")} />
          </Field>
          <Button type="submit" className="w-full" loading={emailForm.formState.isSubmitting}>Send OTP</Button>
        </form>
      ) : (
        <form onSubmit={resetForm.handleSubmit(reset)} className="space-y-4" noValidate>
          <Field label="OTP" htmlFor="code" error={resetForm.formState.errors.code?.message}>
            <Input id="code" inputMode="numeric" maxLength={6} className="text-center tracking-[0.4em]" {...resetForm.register("code")} />
          </Field>
          <Field label="New password" htmlFor="np" error={resetForm.formState.errors.new_password?.message}>
            <Input id="np" type="password" autoComplete="new-password" {...resetForm.register("new_password")} />
          </Field>
          <Field label="Confirm new password" htmlFor="cp" error={resetForm.formState.errors.confirm?.message}>
            <Input id="cp" type="password" autoComplete="new-password" {...resetForm.register("confirm")} />
          </Field>
          <Button type="submit" className="w-full" loading={resetForm.formState.isSubmitting}>Reset password</Button>
          <Button type="button" variant="ghost" className="w-full" onClick={() => setEmail(null)}>Use a different email</Button>
        </form>
      )}
    </AuthShell>
  );
}
