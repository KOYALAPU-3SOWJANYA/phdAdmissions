import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api";
import { AuthShell } from "./AuthShell";
import { otpRule } from "./schemas";

const schema = z.object({ email: z.string().email("Enter a valid email"), code: otpRule });
type Form = z.infer<typeof schema>;

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const autoResent = useRef(false);
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { email: params.get("email") ?? "", code: "" },
  });

  const resend = async () => {
    const email = getValues("email");
    if (!email) return setError("Enter your email first");
    setResending(true);
    try {
      const { data } = await api.post("/auth/resend-otp", { email });
      toast.success(data.message);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setResending(false);
    }
  };

  useEffect(() => {
    if (params.get("resend") === "1" && !autoResent.current) {
      autoResent.current = true;
      void resend();
    }
  }, []);

  const onSubmit = async (values: Form) => {
    setError(null);
    try {
      const { data } = await api.post("/auth/verify-email", values);
      toast.success(data.message);
      navigate("/login", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <AuthShell
      title="Verify your email"
      description="Enter the 6 digit OTP we sent to your email. It is valid for 10 minutes."
      footer={<Link to="/login" className="text-secondary hover:underline">Back to sign in</Link>}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {params.get("resend") === "1" && <Alert variant="warning">Your email is not verified yet. We have sent you a new OTP.</Alert>}
        {error && <Alert variant="destructive">{error}</Alert>}
        <Field label="Email address" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label="OTP" htmlFor="code" error={errors.code?.message}>
          <Input id="code" inputMode="numeric" maxLength={6} className="text-center text-lg tracking-[0.5em]" aria-invalid={!!errors.code} {...register("code")} />
        </Field>
        <Button type="submit" className="w-full" loading={isSubmitting}>Verify and activate</Button>
        <Button type="button" variant="ghost" className="w-full" onClick={resend} loading={resending}>Resend OTP</Button>
      </form>
    </AuthShell>
  );
}
